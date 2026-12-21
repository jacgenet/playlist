<#
  SpinSync: sends Malcolm's iTunes class playlists to the Spinning Ninja playlist app.

  Runs quietly in the background (started at Windows sign-in by the installer). Every minute it
  checks two places and uploads a file when its contents have changed:
    1. The iTunes library XML ("iTunes Library.xml"). The app only imports playlists inside the
       "Spin Classes" playlist folder; everything else in the library is ignored.
    2. The "Spin Class Exports" folder in Music, for playlists exported by hand from iTunes
       (File > Library > Export Playlist..., as XML or Text; XML keeps BPM).
  If the computer is offline or asleep, changes are sent the next time it can reach the app.

  Works with Windows PowerShell 5.1 (built into Windows 10 and 11) and PowerShell 7.
  Settings live in %LOCALAPPDATA%\SpinSync\config.json; the log is sync.log next to it.

  Run once by hand (for testing):  powershell -ExecutionPolicy Bypass -File SpinSync.ps1 -Once
#>
param(
    [switch]$Once,
    [string]$DataDir = ""
)

$ErrorActionPreference = 'Stop'
$AgentVersion = '0.1.0'

if (-not $DataDir) { $DataDir = Join-Path $env:LOCALAPPDATA 'SpinSync' }
$ConfigPath = Join-Path $DataDir 'config.json'
$StatePath = Join-Path $DataDir 'state.json'
$LogPath = Join-Path $DataDir 'sync.log'

function Write-Log([string]$Message) {
    $line = '{0}  {1}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $Message
    try {
        if ((Test-Path $LogPath) -and (Get-Item $LogPath).Length -gt 1MB) {
            Move-Item -Force $LogPath "$LogPath.old"
        }
        Add-Content -Path $LogPath -Value $line -Encoding UTF8
    } catch { }
    if ($Once -or [Environment]::UserInteractive) { Write-Host $line }
}

function Read-Json([string]$Path) {
    if (-not (Test-Path $Path)) { return $null }
    return (Get-Content -Raw -Encoding UTF8 $Path | ConvertFrom-Json)
}

function Get-Config {
    $cfg = Read-Json $ConfigPath
    if (-not $cfg) { throw "No settings found at $ConfigPath. Run the installer first." }
    if (-not $cfg.ServerUrl -or -not $cfg.Token) { throw "ServerUrl and Token must be set in $ConfigPath." }
    $music = [Environment]::GetFolderPath('MyMusic')
    if (-not $music) { $music = Join-Path $HOME 'Music' }
    $library = $cfg.LibraryXml
    if (-not $library) {
        # The iTunes folder is usually in Music, but can be on another drive (e.g. G:\Music\iTunes).
        $candidates = @((Join-Path $music 'iTunes'))
        foreach ($d in [IO.DriveInfo]::GetDrives()) {
            if ($d.DriveType -eq 'Fixed' -and $d.IsReady) { $candidates += (Join-Path $d.RootDirectory.FullName 'Music\iTunes') }
        }
        foreach ($dir in $candidates) {
            foreach ($file in @('iTunes Library.xml', 'iTunes Music Library.xml')) {
                $candidate = Join-Path $dir $file
                if (Test-Path -LiteralPath $candidate) { $library = $candidate; break }
            }
            if ($library) { break }
        }
        if (-not $library) { $library = Join-Path $music 'iTunes\iTunes Library.xml' }
    }
    $exports = $cfg.ExportsFolder
    if (-not $exports) { $exports = Join-Path $music 'Spin Class Exports' }
    $interval = 60
    if ($cfg.IntervalSeconds) { $interval = [int]$cfg.IntervalSeconds }
    return [pscustomobject]@{
        ServerUrl = $cfg.ServerUrl.TrimEnd('/')
        Token = $cfg.Token
        LibraryXml = $library
        ExportsFolder = $exports
        IntervalSeconds = [Math]::Max(15, $interval)
    }
}

# --- state: which file contents were already sent -------------------------------------------

$script:State = @{}
function Load-State {
    $script:State = @{}
    $raw = Read-Json $StatePath
    if ($raw) { foreach ($p in $raw.PSObject.Properties) { $script:State[$p.Name] = $p.Value } }
}
function Save-State {
    $obj = New-Object psobject
    foreach ($k in $script:State.Keys) { $obj | Add-Member -NotePropertyName $k -NotePropertyValue $script:State[$k] }
    $obj | ConvertTo-Json -Depth 4 | Set-Content -Encoding UTF8 $StatePath
}

# --- HTTP --------------------------------------------------------------------------------------

if ($PSVersionTable.PSVersion.Major -lt 6) {
    Add-Type -AssemblyName System.Net.Http
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
}
$script:Http = $null
function Get-Http($cfg) {
    if (-not $script:Http) {
        $script:Http = New-Object System.Net.Http.HttpClient
        $script:Http.Timeout = [TimeSpan]::FromMinutes(5)
        $script:Http.DefaultRequestHeaders.UserAgent.ParseAdd("SpinSync/$AgentVersion")
    }
    $script:Http.DefaultRequestHeaders.Authorization =
        New-Object System.Net.Http.Headers.AuthenticationHeaderValue('Bearer', $cfg.Token)
    return $script:Http
}

function Get-ErrorDetail([string]$Body) {
    try { $j = $Body | ConvertFrom-Json; if ($j.detail) { return [string]$j.detail } } catch { }
    if ($Body.Length -gt 300) { return $Body.Substring(0, 300) }
    return $Body
}

function Invoke-Ping($cfg) {
    $resp = (Get-Http $cfg).GetAsync("$($cfg.ServerUrl)/api/sync/agent/ping").GetAwaiter().GetResult()
    $body = $resp.Content.ReadAsStringAsync().GetAwaiter().GetResult()
    return [pscustomobject]@{ Code = [int]$resp.StatusCode; Body = $body }
}

function Compress-Gzip([byte[]]$Bytes) {
    $out = New-Object System.IO.MemoryStream
    $gz = New-Object System.IO.Compression.GZipStream($out, [System.IO.Compression.CompressionMode]::Compress)
    $gz.Write($Bytes, 0, $Bytes.Length)
    $gz.Close()
    return $out.ToArray()
}

function Send-File($cfg, [string]$Path) {
    $bytes = Compress-Gzip ([System.IO.File]::ReadAllBytes($Path))
    $content = New-Object System.Net.Http.MultipartFormDataContent
    $file = New-Object System.Net.Http.ByteArrayContent(, $bytes)
    $file.Headers.ContentType = New-Object System.Net.Http.Headers.MediaTypeHeaderValue('application/gzip')
    $content.Add($file, 'file', ([IO.Path]::GetFileName($Path) + '.gz'))
    try {
        $resp = (Get-Http $cfg).PostAsync("$($cfg.ServerUrl)/api/sync/agent/upload", $content).GetAwaiter().GetResult()
        $body = $resp.Content.ReadAsStringAsync().GetAwaiter().GetResult()
        return [pscustomobject]@{ Code = [int]$resp.StatusCode; Body = $body }
    } finally {
        $content.Dispose()
    }
}

# --- one pass ----------------------------------------------------------------------------------

function Get-CandidateFiles($cfg) {
    $files = @()
    if (Test-Path -LiteralPath $cfg.LibraryXml) { $files += (Get-Item -LiteralPath $cfg.LibraryXml) }
    if (Test-Path -LiteralPath $cfg.ExportsFolder) {
        $files += @(Get-ChildItem -LiteralPath $cfg.ExportsFolder -File -ErrorAction SilentlyContinue |
            Where-Object { $_.Extension -eq '.xml' -or $_.Extension -eq '.txt' })
    }
    return $files
}

$script:LastPing = [datetime]::MinValue
$script:Warned = @{}

function Invoke-SyncPass($cfg) {
    $files = @(Get-CandidateFiles $cfg)
    if ($files.Count -eq 0 -and -not $script:Warned['nofiles']) {
        Write-Log "Waiting: no iTunes library XML at '$($cfg.LibraryXml)' and no exported .xml or .txt files in '$($cfg.ExportsFolder)'."
        $script:Warned['nofiles'] = $true
    }
    $sentSomething = $false
    foreach ($f in $files) {
        $key = $f.FullName.ToLowerInvariant()
        $prev = $script:State[$key]
        # Cheap check first: skip if size and time are what we saw last time.
        $stamp = '{0}|{1}' -f $f.Length, $f.LastWriteTimeUtc.Ticks
        if ($prev -and $prev.Stamp -eq $stamp) { continue }
        # iTunes rewrites the library XML in several steps; wait until it has settled.
        if (((Get-Date).ToUniversalTime() - $f.LastWriteTimeUtc).TotalSeconds -lt 20) { continue }

        $hash = (Get-FileHash -LiteralPath $f.FullName -Algorithm SHA256).Hash
        if ($prev -and ($prev.Hash -eq $hash)) {
            $script:State[$key] = [pscustomobject]@{ Stamp = $stamp; Hash = $hash; Result = $prev.Result }
            Save-State
            continue
        }

        Write-Log "Sending '$($f.Name)' ($([Math]::Round($f.Length / 1MB, 1)) MB)..."
        try {
            $r = Send-File $cfg $f.FullName
        } catch {
            Write-Log "Could not reach the app ($($_.Exception.Message)). Will try again."
            return
        }
        $sentSomething = $true
        if ($r.Code -eq 200) {
            $msg = ($r.Body | ConvertFrom-Json).message
            Write-Log "Done: $msg"
            $script:State[$key] = [pscustomobject]@{ Stamp = $stamp; Hash = $hash; Result = 'ok' }
        } elseif ($r.Code -eq 401) {
            Write-Log "The app refused the sync token (it may have been revoked). Ask for a new token and run the installer again."
            return
        } elseif ($r.Code -eq 400 -or $r.Code -eq 413 -or $r.Code -eq 422) {
            # The file itself is the problem: don't resend it until it changes.
            Write-Log "The app could not use '$($f.Name)': $(Get-ErrorDetail $r.Body)"
            $script:State[$key] = [pscustomobject]@{ Stamp = $stamp; Hash = $hash; Result = 'rejected' }
        } else {
            Write-Log "The app had a problem (HTTP $($r.Code)): $(Get-ErrorDetail $r.Body). Will try again."
            return
        }
        Save-State
    }
    # Let the app know we're alive, so the admin page shows "last seen".
    if (-not $sentSomething -and ((Get-Date) - $script:LastPing).TotalMinutes -ge 30) {
        try {
            $p = Invoke-Ping $cfg
            if ($p.Code -eq 401) { Write-Log 'The app refused the sync token (it may have been revoked).' }
            $script:LastPing = Get-Date
        } catch {
            Write-Log "Could not reach the app ($($_.Exception.Message)). Will try again."
        }
    }
}

# --- main ----------------------------------------------------------------------------------------

New-Item -ItemType Directory -Force -Path $DataDir | Out-Null
$mutex = New-Object System.Threading.Mutex($false, 'Local\SpinSync')
if (-not $Once -and -not $mutex.WaitOne(0)) {
    Write-Log 'SpinSync is already running.'
    exit 0
}
try {
    $cfg = Get-Config
    Load-State
    Write-Log "SpinSync $AgentVersion started. Library: '$($cfg.LibraryXml)'. Exports folder: '$($cfg.ExportsFolder)'. App: $($cfg.ServerUrl)"
    while ($true) {
        try {
            $cfg = Get-Config
            Invoke-SyncPass $cfg
        } catch {
            Write-Log "Error: $($_.Exception.Message)"
        }
        if ($Once) { break }
        Start-Sleep -Seconds $cfg.IntervalSeconds
    }
} finally {
    if (-not $Once) { $mutex.ReleaseMutex() }
}
