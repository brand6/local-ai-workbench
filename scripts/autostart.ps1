#Requires -Version 5.1
<#
.SYNOPSIS
Registers (or removes) the Windows Task Scheduler entries that keep the Local AI Workbench
web server running: one that starts it hidden at user logon, and one watchdog that restarts
it if the process disappeared.

.DESCRIPTION
The logon task runs scripts/start-server-hidden.vbs with wscript.exe, so no console window
appears. The launcher starts the built server (dist/server/server/index.js), waits until
http://127.0.0.1:3987 answers, then opens the default browser at that URL.

The watchdog runs the same launcher every 5 minutes in quiet mode: it probes the port and
only starts the server when nothing is listening, without opening a browser. Node stdout and
stderr are appended to %LOCALAPPDATA%\local-ai-workbench\logs\server.log so an unexpected
exit leaves a stack trace.

.PARAMETER Action
install   - create or update the logon and watchdog tasks
uninstall - remove both tasks
status    - show task state, log file and whether the server port answers

.PARAMETER StartNow
With install, start the logon task immediately instead of waiting for the next logon.

.EXAMPLE
npm run autostart:install
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/autostart.ps1 status
#>
[CmdletBinding()]
param(
  [Parameter(Position = 0)]
  [ValidateSet("install", "uninstall", "status")]
  [string]$Action = "status",
  [switch]$StartNow
)

$ErrorActionPreference = "Stop"

$TaskName = "Local AI Workbench Server"
$TaskDescription = "Starts the Local AI Workbench web server (http://127.0.0.1:3987) hidden at logon."
$WatchdogTaskName = "Local AI Workbench Watchdog"
$WatchdogTaskDescription = "Restarts the Local AI Workbench web server if it is not listening on http://127.0.0.1:3987."
$WatchdogIntervalMinutes = 5
$RepoRoot = Split-Path -Parent $PSScriptRoot
$Launcher = Join-Path $PSScriptRoot "start-server-hidden.vbs"
$Entry = Join-Path $RepoRoot "dist\server\server\index.js"
$LogPath = Join-Path $env:LOCALAPPDATA "local-ai-workbench\logs\server.log"
$Port = 3987

function Get-TaskUser {
  return "$env:USERDOMAIN\$env:USERNAME"
}

function Test-ServerPort {
  param([int]$PortNumber)

  $client = New-Object System.Net.Sockets.TcpClient
  try {
    $async = $client.BeginConnect("127.0.0.1", $PortNumber, $null, $null)
    if (-not $async.AsyncWaitHandle.WaitOne(500)) {
      return $false
    }
    $client.EndConnect($async)
    return $true
  }
  catch {
    return $false
  }
  finally {
    $client.Close()
  }
}

function Install-Autostart {
  if (-not (Test-Path -LiteralPath $Launcher)) {
    throw "Missing launcher: $Launcher"
  }
  if (-not (Test-Path -LiteralPath $Entry)) {
    throw "Missing build output: $Entry. Run 'npm run build' first, then retry."
  }

  $wscript = Join-Path $env:SystemRoot "System32\wscript.exe"
  $user = Get-TaskUser
  $principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited

  $logonAction = New-ScheduledTaskAction -Execute $wscript -Argument "`"$Launcher`" $Port" -WorkingDirectory $RepoRoot
  $logonTrigger = New-ScheduledTaskTrigger -AtLogOn -User $user
  $logonSettings = New-ScheduledTaskSettingsSet `
    -AllowStartIfOnBatteries `
    -DontStopIfGoingOnBatteries `
    -ExecutionTimeLimit ([TimeSpan]::Zero) `
    -MultipleInstances IgnoreNew
  # Logon-triggered work should not be cancelled when the user comes back to the machine.
  if ($null -ne $logonSettings.IdleSettings) {
    $logonSettings.IdleSettings.StopOnIdleEnd = $false
  }

  $watchdogAction = New-ScheduledTaskAction -Execute $wscript -Argument "`"$Launcher`" $Port quiet" -WorkingDirectory $RepoRoot
  $watchdogTrigger = New-ScheduledTaskTrigger -Once -At ((Get-Date).AddMinutes(1)) `
    -RepetitionInterval (New-TimeSpan -Minutes $WatchdogIntervalMinutes)
  $watchdogSettings = New-ScheduledTaskSettingsSet `
    -AllowStartIfOnBatteries `
    -DontStopIfGoingOnBatteries `
    -StartWhenAvailable `
    -ExecutionTimeLimit (New-TimeSpan -Minutes 10) `
    -MultipleInstances IgnoreNew
  if ($null -ne $watchdogSettings.IdleSettings) {
    $watchdogSettings.IdleSettings.StopOnIdleEnd = $false
  }

  try {
    Register-ScheduledTask -TaskName $TaskName -Action $logonAction -Trigger $logonTrigger `
      -Settings $logonSettings -Principal $principal -Description $TaskDescription -Force | Out-Null
    Register-ScheduledTask -TaskName $WatchdogTaskName -Action $watchdogAction -Trigger $watchdogTrigger `
      -Settings $watchdogSettings -Principal $principal -Description $WatchdogTaskDescription -Force | Out-Null
  }
  catch [System.UnauthorizedAccessException] {
    throw "Access denied while registering the scheduled task. Retry from an elevated PowerShell (Run as administrator)."
  }

  Write-Host "Installed scheduled task '$TaskName' (trigger: logon of $user)."
  Write-Host "Installed scheduled task '$WatchdogTaskName' (every $WatchdogIntervalMinutes minutes, quiet mode)."
  Write-Host "Launcher : $Launcher"
  Write-Host "Entry    : $Entry"
  Write-Host "Port     : $Port"
  Write-Host "Log      : $LogPath"

  if ($StartNow) {
    Start-ScheduledTask -TaskName $TaskName
    Write-Host "Task started. The browser opens once the server is ready."
  }
}

function Uninstall-Autostart {
  $removedCount = 0

  foreach ($name in @($TaskName, $WatchdogTaskName)) {
    $task = Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue
    if ($null -eq $task) {
      Write-Host "Scheduled task '$name' is not installed."
      continue
    }

    Unregister-ScheduledTask -TaskName $name -Confirm:$false
    Write-Host "Removed scheduled task '$name'."
    $removedCount += 1
  }

  if ($removedCount -gt 0 -and (Test-ServerPort -PortNumber $Port)) {
    Write-Host "Note: an already running server on port $Port keeps running until you stop it."
  }
}

function Show-Status {
  foreach ($name in @($TaskName, $WatchdogTaskName)) {
    $task = Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue
    if ($null -eq $task) {
      Write-Host "Scheduled task '$name': NOT installed"
      continue
    }

    $info = Get-ScheduledTaskInfo -TaskName $name
    Write-Host "Scheduled task '$name': installed"
    Write-Host "  State    : $($task.State)"
    Write-Host ("  Last run : {0} (result 0x{1:X})" -f $info.LastRunTime, $info.LastTaskResult)
    Write-Host "  Next run : $($info.NextRunTime)"
  }

  if (Test-Path -LiteralPath $LogPath) {
    $log = Get-Item -LiteralPath $LogPath
    Write-Host ("Log      : {0} ({1:N1} KB, last write {2:yyyy-MM-dd HH:mm:ss})" -f $LogPath, ($log.Length / 1KB), $log.LastWriteTime)
  }
  else {
    Write-Host "Log      : not created yet ($LogPath)"
  }

  $running = Test-ServerPort -PortNumber $Port
  $state = if ($running) { "running" } else { "not running" }
  Write-Host "Server http://127.0.0.1:$Port : $state"
}

switch ($Action) {
  "install" { Install-Autostart }
  "uninstall" { Uninstall-Autostart }
  "status" { Show-Status }
}
