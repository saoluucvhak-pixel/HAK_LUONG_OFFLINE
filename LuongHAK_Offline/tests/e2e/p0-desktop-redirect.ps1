# P0 (2.1.44): Setup with Desktop redirected through a junction (OneDrive-style).
# Runs only on an isolated GitHub-hosted Windows runner. Parameters: official EXE, candidate EXE, evidence dir.
param([Parameter(Mandatory)][string]$Official,[Parameter(Mandatory)][string]$Candidate,[Parameter(Mandatory)][string]$Evidence)
$ErrorActionPreference = 'Stop'
$hostedRunner = ($env:GITHUB_ACTIONS -eq 'true' -and $env:RUNNER_ENVIRONMENT -eq 'github-hosted')
# A dedicated QA VM is accepted only with an explicit operator marker (never a payroll machine): see docs/QA_WINDOWS_PACKAGE_2144.md.
$qaVm = ($env:HAK_QA_ISOLATED_VM -eq '1' -and (Test-Path 'C:\HAK_QA_ISOLATED_VM.marker'))
if ($env:OS -ne 'Windows_NT' -or -not ($hostedRunner -or $qaVm)) { throw 'Isolated GitHub-hosted runner or marked QA VM required' }
if (-not $env:RUNNER_TEMP) { $env:RUNNER_TEMP = $env:TEMP }
[void][IO.Directory]::CreateDirectory($Evidence)
$results = [Collections.Generic.List[object]]::new()
function Record([string]$id,[bool]$ok,[string]$detail) {
  $results.Add([pscustomobject]@{ id=$id; result=$(if($ok){'PASS'}else{'FAIL'}); detail=$detail })
  Write-Host ("{0} {1} - {2}" -f $(if($ok){'PASS'}else{'FAIL'}),$id,$detail)
}
$stateRoot = Join-Path $env:LOCALAPPDATA 'HAK\LuongOffline'
$shell = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders'
$shell2 = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\Shell Folders'
$origDesktop = (Get-ItemProperty $shell).Desktop
$origDesktopExpanded = [Environment]::ExpandEnvironmentVariables($origDesktop)
$realDesktop = [Environment]::GetFolderPath('DesktopDirectory')
$oneDrive = Join-Path $env:USERPROFILE 'OneDriveFake'
$oneDriveTarget = Join-Path $env:RUNNER_TEMP 'onedrive-backing'
$redirected = Join-Path $oneDrive 'Desktop'
$installDir = Join-Path $env:LOCALAPPDATA 'Programs\hak-p0'
$sentinel = Join-Path $redirected 'Tính Lương HAK.lnk'
function Use-Desktop([string]$path) {
  Set-ItemProperty $shell -Name Desktop -Value $path -Type ExpandString
  Set-ItemProperty $shell2 -Name Desktop -Value $path
}
function Redirect-On {
  if (-not (Test-Path $oneDriveTarget)) { [void][IO.Directory]::CreateDirectory((Join-Path $oneDriveTarget 'Desktop')) }
  if (-not (Test-Path $oneDrive)) { [void](New-Item -ItemType Junction -Path $oneDrive -Target $oneDriveTarget) }
  Use-Desktop $redirected
  # Known-folder paths are cached per process: ask a fresh process, as Setup will be.
  $d = (& "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -Command "[Environment]::GetFolderPath('DesktopDirectory')").Trim()
  if ($d -ne $redirected) { throw "Desktop redirect not effective: $d" }
}
function Redirect-Off { Use-Desktop $origDesktop }
function Hash-Tree([string]$dir) {
  $h = [ordered]@{}
  foreach ($name in @('data.sqlite','installId','license.fixture')) {
    $f = Join-Path $dir $name
    if (Test-Path $f) { $h[$name] = (Get-FileHash $f -Algorithm SHA256).Hash }
  }
  return $h
}
function Run-Setup([string]$exe,[string]$name) {
  $p = Start-Process $exe -ArgumentList '/S',"/D=$installDir" -PassThru -Wait
  Copy-Item (Join-Path $stateRoot 'setup-transaction-error.txt') (Join-Path $Evidence "$name-setup-transaction-error.txt") -ErrorAction SilentlyContinue
  Copy-Item (Join-Path $stateRoot 'setup-shortcut-log.txt') (Join-Path $Evidence "$name-setup-shortcut-log.txt") -ErrorAction SilentlyContinue
  Copy-Item (Join-Path $stateRoot 'setup-shortcut-skip-nsis.txt') (Join-Path $Evidence "$name-setup-shortcut-skip-nsis.txt") -ErrorAction SilentlyContinue
  return $p.ExitCode
}
function Seed-Data {
  # Stand-ins for SQLite/account/licence/installId: the lifecycle must leave every byte untouched.
  foreach ($dir in @((Join-Path $env:APPDATA 'luong-hak'), $stateRoot)) { [void][IO.Directory]::CreateDirectory($dir) }
  [IO.File]::WriteAllBytes((Join-Path $env:APPDATA 'luong-hak\data.sqlite'), [byte[]](1..255))
  [IO.File]::WriteAllText((Join-Path $stateRoot 'installId'), [Guid]::NewGuid().ToString())
  [IO.File]::WriteAllText((Join-Path $stateRoot 'license.fixture'), 'licence-fixture-not-a-secret')
}
function Snapshot { @{ app = Hash-Tree (Join-Path $env:APPDATA 'luong-hak'); state = Hash-Tree $stateRoot } }
function Same($a,$b) {
  if (-not (($a.app | ConvertTo-Json -Compress) -eq ($b.app | ConvertTo-Json -Compress) -and ($a.state | ConvertTo-Json -Compress) -eq ($b.state | ConvertTo-Json -Compress))) { Write-Host ('DIFF before=' + ($a | ConvertTo-Json -Compress) + ' after=' + ($b | ConvertTo-Json -Compress)) } ($a.app | ConvertTo-Json -Compress) -eq ($b.app | ConvertTo-Json -Compress) -and ($a.state | ConvertTo-Json -Compress) -eq ($b.state | ConvertTo-Json -Compress) }
function Linked-Desktop-Untouched { (Test-Path $sentinel) -and ((Get-Content $sentinel -Raw) -eq 'user file') }
function Start-Link {
  $programs = & "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -Command "[Environment]::GetFolderPath('Programs')"
  Get-ChildItem $programs.Trim() -Recurse -Filter *.lnk -ErrorAction SilentlyContinue | Where-Object { $_.Name -match 'L.{1,3}ng HAK|Tinh Luong' } | Select-Object -First 1 -ExpandProperty FullName
}
try {
  Seed-Data
  Redirect-On
  [IO.File]::WriteAllText($sentinel, 'user file')
  $before = Snapshot

  # 1. Official 2.1.44 must reproduce the defect.
  $code = Run-Setup $Official 'official-fresh'
  $err = Get-Content (Join-Path $Evidence 'official-fresh-setup-transaction-error.txt') -Raw -Encoding Unicode -ErrorAction SilentlyContinue
  Record 'P0-official-reproduces' ($code -ne 0 -and $err -match 'Activate: 1 - Setup shortcut may not traverse a junction or symlink') "exit=$code log=[$($err.Trim())]"
  Record 'P0-official-data-intact' (Same $before (Snapshot)) 'data tree unchanged after failed official setup'
  Remove-Item (Join-Path $stateRoot 'setup-transaction-error.txt') -Force -ErrorAction SilentlyContinue

  # 2. Candidate: fresh install on redirected Desktop.
  $code = Run-Setup $Candidate 'cand-fresh'
  Record 'P0-cand-fresh-install' ($code -eq 0 -and ($null -ne (Get-ChildItem $installDir -Filter *.exe -ErrorAction SilentlyContinue | Where-Object Name -notmatch 'nstall'))) "exit=$code"
  Record 'P0-cand-skip-logged' ((Get-Content (Join-Path $Evidence 'cand-fresh-setup-shortcut-log.txt') -Raw -ErrorAction SilentlyContinue) -match 'Skipped optional Desktop shortcut') 'skip reason logged'
  Record 'P0-cand-nothing-through-junction' (Linked-Desktop-Untouched -and -not (Get-ChildItem $oneDriveTarget -Recurse -Filter *.lnk | Where-Object { $_.Name -ne 'Tính Lương HAK.lnk' })) 'no shortcut read/created/changed through junction'
  Record 'P0-cand-startmenu-ok' ([bool](Start-Link)) "Start Menu shortcut: $(Start-Link)"
  Record 'P0-cand-data-intact-fresh' (Same $before (Snapshot)) 'data tree unchanged'

  # 3. In-place update / Repair (same EXE over itself) on redirected Desktop.
  $code = Run-Setup $Candidate 'cand-repair'
  Record 'P0-cand-repair' ($code -eq 0 -and (Same $before (Snapshot)) -and (Linked-Desktop-Untouched)) "exit=$code"

  # 4. Normal Desktop: update path creates the Desktop shortcut and keeps data.
  Redirect-Off
  $code = Run-Setup $Candidate 'cand-normal-desktop'
  $normalLink = Join-Path $origDesktopExpanded 'Tính Lương HAK.lnk'
  Record 'P0-cand-normal-desktop-shortcut' ($code -eq 0 -and (Test-Path $normalLink) -and (Same $before (Snapshot))) "exit=$code desktopLink=$(Test-Path $normalLink)"

  # 5. Uninstall with Desktop redirected: must not delete through the junction; data stays.
  Redirect-On
  $un = Get-ChildItem $installDir -Filter 'Uninstall*.exe' | Select-Object -First 1
  $p = Start-Process $un.FullName -ArgumentList '/S' -PassThru -Wait
  Copy-Item (Join-Path $stateRoot 'setup-shortcut-skip-nsis.txt') (Join-Path $Evidence 'cand-uninstall-setup-shortcut-skip-nsis.txt') -ErrorAction SilentlyContinue
  Record 'P0-cand-uninstall-redirected' ($p.ExitCode -eq 0 -and (Linked-Desktop-Untouched) -and (Same $before (Snapshot))) "exit=$($p.ExitCode); sentinel in junction kept; data kept"

  # 6. Reinstall after uninstall on redirected Desktop.
  $code = Run-Setup $Candidate 'cand-reinstall'
  Record 'P0-cand-reinstall' ($code -eq 0 -and (Same $before (Snapshot)) -and (Linked-Desktop-Untouched)) "exit=$code"
} finally {
  Redirect-Off
  $results | ConvertTo-Json | Set-Content (Join-Path $Evidence 'p0-results.json')
}
if ($results | Where-Object result -eq 'FAIL') { throw 'P0 desktop-redirect scenario has failures' }
