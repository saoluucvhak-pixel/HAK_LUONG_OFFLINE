# Runs INSIDE a Standard User session (started by run-standard-user.ps1 via a Limited scheduled task).
# Records the real rights of the token, then runs the two P0 scenario scripts unchanged. Synthetic data only.
param([Parameter(Mandatory)][string]$Stage)
$ErrorActionPreference = 'Continue'
$ev = Join-Path $Stage 'evidence'; [void][IO.Directory]::CreateDirectory($ev)
$env:GITHUB_ACTIONS = 'true'; $env:RUNNER_ENVIRONMENT = 'github-hosted'   # parent verified it is a hosted runner
$env:RUNNER_TEMP = Join-Path $Stage 'tmp'; [void][IO.Directory]::CreateDirectory($env:RUNNER_TEMP)
$id = [Security.Principal.WindowsIdentity]::GetCurrent(); $pr = [Security.Principal.WindowsPrincipal]$id
$groups = (whoami /groups /fo csv | ConvertFrom-Csv)
$priv = (whoami /priv /fo csv | ConvertFrom-Csv)
$rights = [ordered]@{
  user = $id.Name; sid = $id.User.Value
  isAdministratorRole = $pr.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
  highIntegrity = [bool]($groups | Where-Object { $_.'Group Name' -match 'High Mandatory Level|System Mandatory Level' })
  integrity = ($groups | Where-Object { $_.'Group Name' -match 'Mandatory Level' } | Select-Object -First 1 -ExpandProperty 'Group Name')
  enabledPrivileges = @($priv | Where-Object { $_.State -eq 'Enabled' } | ForEach-Object { $_.'Privilege Name' })
  hasSeDebug = [bool]($priv | Where-Object { $_.'Privilege Name' -eq 'SeDebugPrivilege' })
  profile = $env:USERPROFILE; localAppData = $env:LOCALAPPDATA
}
$rights | ConvertTo-Json -Depth 4 | Set-Content (Join-Path $ev 'rights-inner.json')
if ($rights.isAdministratorRole -or $rights.highIntegrity -or $rights.hasSeDebug) { 'FAIL: token is elevated/admin' | Set-Content (Join-Path $ev 'inner-status.txt'); exit 10 }
$pwsh = (Get-Command pwsh).Source; $fail = 0; $blocked = $false
$scenarios = if ($env:HAK_SYMLINK_ONLY -eq '1' -or (Test-Path (Join-Path $Stage 'symlink-only.flag'))) { @('p0-desktop-symlink') } else { @('p0-update-interrupt', 'p0-desktop-redirect') }
foreach ($s in $scenarios) {
  $out = Join-Path $ev "$s.log"
  & $pwsh -NoProfile -File (Join-Path $Stage "$s.ps1") -Official (Join-Path $Stage 'official.exe') -Candidate (Join-Path $Stage 'candidate.exe') -Evidence (Join-Path $ev $s) *>&1 | Tee-Object -FilePath $out | Out-Null
  $code = $LASTEXITCODE; if ($code -eq 2 -and $s -eq 'p0-desktop-symlink') { $blocked = $true } elseif ($code -ne 0) { $fail++ }
  "$s exit=$code" | Add-Content (Join-Path $ev 'inner-status.txt')
}
"failures=$fail" | Add-Content (Join-Path $ev 'inner-status.txt')
exit $(if ($fail) { 1 } elseif ($blocked) { 2 } else { 0 })
