<#
  Installs SpinSync for the signed-in Windows user. No administrator rights needed.
  Double-click "Install SpinSync.cmd" rather than running this directly.
#>
param(
    [string]$Token = "",
    [string]$ServerUrl = ""
)
$ErrorActionPreference = 'Stop'

# The app's address. Use the www address: the bare spinningninja.com only forwards to www,
# and uploads don't survive a redirect.
$DefaultServerUrl = 'https://www.spinningninja.com'
$TaskName = 'SpinSync'
$DataDir = Join-Path $env:LOCALAPPDATA 'SpinSync'
$Here = Split-Path -Parent $MyInvocation.MyCommand.Path

function Say([string]$Text, [string]$Color = 'Gray') { Write-Host $Text -ForegroundColor $Color }

Say ''
Say 'SpinSync installer' 'Cyan'
Say 'This sends the playlists in your iTunes "Spin Classes" folder to the class playlist website.'
Say ''

if (-not $ServerUrl) { $ServerUrl = $DefaultServerUrl }
$ServerUrl = $ServerUrl.TrimEnd('/')

$existing = $null
$configPath = Join-Path $DataDir 'config.json'
if (Test-Path $configPath) { $existing = Get-Content -Raw $configPath | ConvertFrom-Json }

if (-not $Token) {
    Say 'Paste the sync token you were sent (it starts with spsync_), then press Enter.' 'Yellow'
    if ($existing -and $existing.Token) { Say '(Or just press Enter to keep the token that is already set up.)' }
    $Token = (Read-Host 'Token').Trim()
    if (-not $Token -and $existing) { $Token = $existing.Token }
}
if (-not $Token.StartsWith('spsync_')) {
    Say 'That does not look like a sync token. Nothing was installed.' 'Red'
    exit 1
}

# 1. Copy the agent and write its settings.
New-Item -ItemType Directory -Force -Path $DataDir | Out-Null
Copy-Item -Force (Join-Path $Here 'SpinSync.ps1') (Join-Path $DataDir 'SpinSync.ps1')
Copy-Item -Force (Join-Path $Here 'Uninstall-SpinSync.ps1') (Join-Path $DataDir 'Uninstall-SpinSync.ps1')
Get-ChildItem $DataDir -Filter *.ps1 | Unblock-File -ErrorAction SilentlyContinue

$config = [ordered]@{
    ServerUrl = $ServerUrl
    Token = $Token
    LibraryXml = ''        # empty = find "iTunes Library.xml" in the Music folder
    ExportsFolder = ''     # empty = Music\Spin Class Exports
    IntervalSeconds = 60
}
if ($existing) {
    if ($existing.LibraryXml) { $config.LibraryXml = $existing.LibraryXml }
    if ($existing.ExportsFolder) { $config.ExportsFolder = $existing.ExportsFolder }
}
$config | ConvertTo-Json | Set-Content -Encoding UTF8 $configPath

# 2. Check the token works.
Say ''
Say "Checking the connection to $ServerUrl ..."
. {
    if ($PSVersionTable.PSVersion.Major -lt 6) {
        [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
    }
    try {
        $r = Invoke-RestMethod -Uri "$ServerUrl/api/sync/agent/ping" -Headers @{ Authorization = "Bearer $Token" } -TimeoutSec 30
        Say "Connected. The app will import playlists from your iTunes folder named ""$($r.playlist_folder)""." 'Green'
    } catch {
        $code = $null
        try { $code = [int]$_.Exception.Response.StatusCode } catch { }
        if ($code -eq 401) {
            Say 'The app did not accept that token. Ask for a new one and run this installer again.' 'Red'
            exit 1
        }
        Say "Could not reach the app right now ($($_.Exception.Message))." 'Yellow'
        Say 'SpinSync will keep trying in the background.' 'Yellow'
    }
}

# 3. Check the iTunes XML and create the exports folder.
$music = [Environment]::GetFolderPath('MyMusic')
if (-not $music) { $music = Join-Path $HOME 'Music' }
$exports = if ($config.ExportsFolder) { $config.ExportsFolder } else { Join-Path $music 'Spin Class Exports' }
New-Item -ItemType Directory -Force -Path $exports | Out-Null
$library = if ($config.LibraryXml) { $config.LibraryXml } else { Join-Path $music 'iTunes\iTunes Library.xml' }
Say ''
$found = (Test-Path $library) -or (Test-Path (Join-Path $music 'iTunes\iTunes Music Library.xml'))
foreach ($d in [IO.DriveInfo]::GetDrives()) {
    if ($d.DriveType -eq 'Fixed' -and $d.IsReady -and (Test-Path (Join-Path $d.RootDirectory.FullName 'Music\iTunes\iTunes Library.xml'))) { $found = $true }
}
if ($found) {
    Say "Found your iTunes library file." 'Green'
} else {
    Say 'Your iTunes library file was not found. To turn it on, in iTunes choose' 'Yellow'
    Say '  Edit > Preferences > Advanced > "Share iTunes Library XML with other applications".' 'Yellow'
    Say "Or export a playlist (File > Library > Export Playlist..., XML or Text) into: $exports" 'Yellow'
}

# 4. Start automatically at sign-in, then start now.
$agent = Join-Path $DataDir 'SpinSync.ps1'
$psArgs = "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File ""$agent"""
$started = $false
try {
    $action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument $psArgs
    $trigger = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
    $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
        -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 5) `
        -MultipleInstances IgnoreNew
    $principal = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Limited
    Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings `
        -Principal $principal -Description 'Sends iTunes spin class playlists to the playlist website.' -Force | Out-Null
    Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
    Start-ScheduledTask -TaskName $TaskName
    $started = $true
} catch {
    # Some PCs don't let normal users create scheduled tasks: use the Startup folder instead.
    $startup = [Environment]::GetFolderPath('Startup')
    $shell = New-Object -ComObject WScript.Shell
    $lnk = $shell.CreateShortcut((Join-Path $startup 'SpinSync.lnk'))
    $lnk.TargetPath = 'powershell.exe'
    $lnk.Arguments = $psArgs
    $lnk.WindowStyle = 7
    $lnk.Save()
    Start-Process powershell.exe -ArgumentList $psArgs -WindowStyle Hidden
    $started = $true
}

Say ''
if ($started) {
    Say 'All set. SpinSync is running and will start by itself whenever you sign in to Windows.' 'Green'
    Say 'Put class playlists inside the "Spin Classes" playlist folder in iTunes, and they will show up on the site.'
    Say "Activity log: $(Join-Path $DataDir 'sync.log')"
}
