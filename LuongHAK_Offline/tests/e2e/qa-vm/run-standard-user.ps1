# GitHub-hosted Windows runner only (admin is used ONLY to create the throw-away local user and stage files).
# Setup, uninstall and the app then run as that user through a RunLevel=Limited scheduled task: no elevation.
param([Parameter(Mandatory)][string]$Official,[Parameter(Mandatory)][string]$Candidate,[Parameter(Mandatory)][string]$Evidence,[switch]$SymlinkOnly,[switch]$GrantSymlinkRight)
$ErrorActionPreference = 'Stop'
if (-not ($env:GITHUB_ACTIONS -eq 'true' -and $env:RUNNER_ENVIRONMENT -eq 'github-hosted')) { throw 'GitHub-hosted runner required' }
$name = 'hakstd'; $stage = 'C:\hakqa-std'
$bytes = New-Object byte[] 18; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$pw = 'Aa1!' + [Convert]::ToBase64String($bytes).Replace('/', 'x').Replace('+', 'y')
Write-Host "::add-mask::$pw"
$sec = ConvertTo-SecureString $pw -AsPlainText -Force
[void][IO.Directory]::CreateDirectory($Evidence)
try {
  New-LocalUser -Name $name -Password $sec -PasswordNeverExpires -AccountNeverExpires | Out-Null
  Add-LocalGroupMember -Group 'Users' -Member $name -ErrorAction SilentlyContinue
  $admins = @(Get-LocalGroupMember -Group 'Administrators' | ForEach-Object { $_.Name })
  $isAdmin = [bool]($admins | Where-Object { $_ -match "\\$name$" })
  Write-Host "Administrators group: $($admins -join ', ')"
  if ($isAdmin) { throw 'Test user unexpectedly in Administrators' }
  # Preparation only: let the throw-away user log on as a batch job (a logon right, NOT a privilege and NOT group membership in Administrators).
  $sid = (New-Object Security.Principal.NTAccount("$env:COMPUTERNAME\$name")).Translate([Security.Principal.SecurityIdentifier]).Value
  $inf = Join-Path $env:RUNNER_TEMP 'sec.inf'; $sdb = Join-Path $env:RUNNER_TEMP 'sec.sdb'
  secedit /export /cfg $inf /areas USER_RIGHTS | Out-Null
  $lines = [Collections.Generic.List[string]](Get-Content $inf -Encoding Unicode)
  $rightsToGrant = @('SeBatchLogonRight', 'SeInteractiveLogonRight'); if ($GrantSymlinkRight) { $rightsToGrant += 'SeCreateSymbolicLinkPrivilege' }
  foreach ($right in $rightsToGrant) {
    $idx = $lines.FindIndex({ param($l) $l -match "^$right\s*=" })
    if ($idx -ge 0) { $lines[$idx] = $lines[$idx] + ",*$sid" } else { $lines.Insert($lines.FindIndex({ param($l) $l -match '^\[Privilege Rights\]' }) + 1, "$right = *$sid") }
  }
  Set-Content $inf $lines -Encoding Unicode
  secedit /configure /db $sdb /cfg $inf /areas USER_RIGHTS | Out-Null
  Write-Host 'Granted logon-as-batch/interactive right to the test user (no administrative privilege).'
  if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }
  [void][IO.Directory]::CreateDirectory($stage)
  Copy-Item $Official (Join-Path $stage 'official.exe'); Copy-Item $Candidate (Join-Path $stage 'candidate.exe')
  $here = Split-Path -Parent $MyInvocation.MyCommand.Path
  Copy-Item (Join-Path $here '..\p0-update-interrupt.ps1') $stage; Copy-Item (Join-Path $here '..\p0-desktop-redirect.ps1') $stage
  Copy-Item (Join-Path $here 'std-user-inner.ps1') $stage; Copy-Item (Join-Path $here '..\p0-desktop-symlink.ps1') $stage
  if ($SymlinkOnly) { 'x' | Set-Content (Join-Path $stage 'symlink-only.flag') }
  icacls $stage /grant "${name}:(OI)(CI)M" | Out-Null
  $pwsh = (Get-Command pwsh).Source
  $action = New-ScheduledTaskAction -Execute $pwsh -Argument "-NoProfile -File `"$stage\std-user-inner.ps1`" -Stage `"$stage`"" -WorkingDirectory $stage
  $principal = New-ScheduledTaskPrincipal -UserId "$env:COMPUTERNAME\$name" -LogonType Password -RunLevel Limited
  $task = New-ScheduledTask -Action $action -Principal $principal -Settings (New-ScheduledTaskSettingsSet -ExecutionTimeLimit (New-TimeSpan -Minutes 45))
  Register-ScheduledTask -TaskName 'HakStdUser' -InputObject $task -User "$env:COMPUTERNAME\$name" -Password $pw | Out-Null
  $info = Get-ScheduledTask -TaskName 'HakStdUser'
  Write-Host "Task principal: user=$($info.Principal.UserId) runLevel=$($info.Principal.RunLevel) logonType=$($info.Principal.LogonType)"
  if ($info.Principal.RunLevel -ne 'Limited') { throw 'Task is not RunLevel=Limited' }
  Start-ScheduledTask -TaskName 'HakStdUser'
  $t0 = Get-Date
  # Start is asynchronous: first wait until the task has really started (Running, or a result other than "not run yet"), then until it ends.
  do { Start-Sleep 2; $st = (Get-ScheduledTask -TaskName 'HakStdUser').State; $lr = (Get-ScheduledTaskInfo -TaskName 'HakStdUser').LastTaskResult } while ($st -ne 'Running' -and $lr -eq 267011 -and ((Get-Date) - $t0).TotalSeconds -lt 90)
  if ($st -ne 'Running' -and $lr -eq 267011) {
    Write-Host '--- Task Scheduler operational log (diagnostic) ---'
    Get-WinEvent -LogName 'Microsoft-Windows-TaskScheduler/Operational' -MaxEvents 25 -ErrorAction SilentlyContinue | ForEach-Object { Write-Host ("{0} id={1} {2}" -f $_.TimeCreated.ToString('s'), $_.Id, ($_.Message -replace '\s+', ' ')) }
    throw 'Scheduled task did not start within 90 s'
  }
  do { Start-Sleep 10; $st = (Get-ScheduledTask -TaskName 'HakStdUser').State } while ($st -eq 'Running' -and ((Get-Date) - $t0).TotalMinutes -lt 44)
  $res = (Get-ScheduledTaskInfo -TaskName 'HakStdUser').LastTaskResult
  Write-Host "Task finished: state=$st lastResult=$res"
  $ev = Join-Path $stage 'evidence'
  if (Test-Path $ev) { Copy-Item $ev\* $Evidence -Recurse -Force }
  [ordered]@{ user = "$env:COMPUTERNAME\$name"; inAdministrators = $isAdmin; taskRunLevel = "$($info.Principal.RunLevel)"; taskLogonType = "$($info.Principal.LogonType)"; lastTaskResult = $res } |
    ConvertTo-Json | Set-Content (Join-Path $Evidence 'rights-outer.json')
  Write-Host '--- rights seen INSIDE the test session ---'
  $ri = Join-Path $Evidence 'rights-inner.json'; if (Test-Path $ri) { $r = Get-Content $ri -Raw | ConvertFrom-Json; Write-Host ("user={0} isAdministratorRole={1} highIntegrity={2} integrity=[{3}] hasSeDebug={4}" -f $r.user, $r.isAdministratorRole, $r.highIntegrity, $r.integrity, $r.hasSeDebug); Write-Host ('enabled privileges: ' + ($r.enabledPrivileges -join ', ')) }
  Get-Content (Join-Path $Evidence 'inner-status.txt') -ErrorAction SilentlyContinue | ForEach-Object { Write-Host $_ }
  foreach ($l in 'p0-update-interrupt.log', 'p0-desktop-redirect.log', 'p0-desktop-symlink.log') { $f = Join-Path $Evidence $l; if (Test-Path $f) { Get-Content $f | Select-String -Pattern '^(PASS|FAIL)' | ForEach-Object { Write-Host $_.Line } } }
  if ($SymlinkOnly -and $res -eq 2) { Write-Host 'SYMLINK scenario BLOCKED_ENV (see log)'; return }
  if ($res -ne 0) { throw "Standard User run failed (task result $res)" }
} finally {
  Unregister-ScheduledTask -TaskName 'HakStdUser' -Confirm:$false -ErrorAction SilentlyContinue
  Remove-LocalUser -Name $name -ErrorAction SilentlyContinue
}
