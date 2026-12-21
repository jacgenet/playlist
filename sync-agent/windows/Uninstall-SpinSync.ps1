<# Removes SpinSync. Double-click "Uninstall SpinSync.cmd" rather than running this directly. #>
$ErrorActionPreference = 'SilentlyContinue'
$DataDir = Join-Path $env:LOCALAPPDATA 'SpinSync'

Unregister-ScheduledTask -TaskName 'SpinSync' -Confirm:$false
Remove-Item -Force (Join-Path ([Environment]::GetFolderPath('Startup')) 'SpinSync.lnk')
# Stop a running copy.
Get-CimInstance Win32_Process -Filter "Name = 'powershell.exe'" |
    Where-Object { $_.CommandLine -like '*SpinSync.ps1*' } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
Start-Sleep -Seconds 1
Remove-Item -Recurse -Force $DataDir
Write-Host 'SpinSync was removed. Your iTunes files were not touched.' -ForegroundColor Green
