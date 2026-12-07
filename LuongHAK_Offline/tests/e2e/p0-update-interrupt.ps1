# P0 follow-up (QA scope only, synthetic data): (A) in-place update official 2.1.44 -> candidate with Desktop
# redirected through a junction; (B) interrupted Setup (killed mid-way) then re-run to recover.
# Isolated GitHub-hosted Windows runner only. Data files are stand-ins, NOT production SQLite/licence.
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
$ps5 = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
$stateRoot = Join-Path $env:LOCALAPPDATA 'HAK\LuongOffline'
$journal = Join-Path $stateRoot 'setup-transaction\journal.json'
$shell = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders'
$shell2 = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\Shell Folders'
$origDesktop = (Get-ItemProperty $shell).Desktop
$origDesktopExpanded = [Environment]::ExpandEnvironmentVariables($origDesktop)
$oneDrive = Join-Path $env:USERPROFILE 'OneDriveFake'
$oneDriveTarget = Join-Path $env:RUNNER_TEMP 'onedrive-backing'
$redirected = Join-Path $oneDrive 'Desktop'
$installDir = Join-Path $env:LOCALAPPDATA 'Programs\hak-p0b'
$sentinel = Join-Path $redirected 'Tính Lương HAK.lnk'
function Use-Desktop([string]$path) { Set-ItemProperty $shell -Name Desktop -Value $path -Type ExpandString; Set-ItemProperty $shell2 -Name Desktop -Value $path }
function Redirect-On {
  if (-not (Test-Path $oneDriveTarget)) { [void][IO.Directory]::CreateDirectory((Join-Path $oneDriveTarget 'Desktop')) }
  if (-not (Test-Path $oneDrive)) { [void](New-Item -ItemType Junction -Path $oneDrive -Target $oneDriveTarget) }
  Use-Desktop $redirected
  $d = (& $ps5 -NoProfile -Command "[Environment]::GetFolderPath('DesktopDirectory')").Trim()
  if ($d -ne $redirected) { throw "Desktop redirect not effective: $d" }
}
function Redirect-Off { Use-Desktop $origDesktop }
function Hash-Data {
  $h = [ordered]@{}
  foreach ($pair in @(@((Join-Path $env:APPDATA 'luong-hak'),'data.sqlite'),@($stateRoot,'installId'),@($stateRoot,'license.fixture'))) {
    $f = Join-Path $pair[0] $pair[1]
    if (Test-Path $f) { $h[$pair[1]] = (Get-FileHash $f -Algorithm SHA256).Hash }
  }
  return ($h | ConvertTo-Json -Compress)
}
function Seed-Data {
  foreach ($dir in @((Join-Path $env:APPDATA 'luong-hak'), $stateRoot)) { [void][IO.Directory]::CreateDirectory($dir) }
  [IO.File]::WriteAllBytes((Join-Path $env:APPDATA 'luong-hak\data.sqlite'), [byte[]](1..255))
  [IO.File]::WriteAllText((Join-Path $stateRoot 'installId'), [Guid]::NewGuid().ToString())
  [IO.File]::WriteAllText((Join-Path $stateRoot 'license.fixture'), 'licence-fixture-not-a-secret')
}
function App-Exe { Get-ChildItem $installDir -Filter *.exe -ErrorAction SilentlyContinue | Where-Object Name -notmatch 'nstall' | Select-Object -First 1 }
# Payload identity = SHA-256 of the installed uninstaller (the Electron app exe is byte-identical across builds,
# so hashing it cannot tell official from candidate). The uninstaller differs: the candidate adds customUnInstall.
function App-Hash {
  $u = Get-ChildItem $installDir -Filter 'Uninstall*.exe' -ErrorAction SilentlyContinue | Select-Object -First 1
  $e = App-Exe
  if ($u -and $e) { (Get-FileHash $u.FullName -Algorithm SHA256).Hash } else { '' }
}
function Start-Link {
  $programs = (& $ps5 -NoProfile -Command "[Environment]::GetFolderPath('Programs')").Trim()
  Get-ChildItem $programs -Recurse -Filter *.lnk -ErrorAction SilentlyContinue | Where-Object { $_.Name -match 'L.{1,3}ng HAK|Tinh Luong' } | Select-Object -First 1 -ExpandProperty FullName
}
function Junction-Untouched { (Test-Path $sentinel) -and ((Get-Content $sentinel -Raw) -eq 'user file') -and -not (Get-ChildItem $oneDriveTarget -Recurse -Filter *.lnk | Where-Object { $_.Name -ne 'Tính Lương HAK.lnk' }) }
function Leftovers { @(Get-ChildItem (Split-Path $installDir) -Filter 'hak-p0b.hak-stage-*' -ErrorAction SilentlyContinue).Count }
function Run-Setup([string]$exe,[string]$name) {
  $p = Start-Process $exe -ArgumentList '/S',"/D=$installDir" -PassThru -Wait
  foreach ($f in 'setup-transaction-error.txt','setup-shortcut-log.txt','setup-shortcut-skip-nsis.txt') { Copy-Item (Join-Path $stateRoot $f) (Join-Path $Evidence "$name-$f") -ErrorAction SilentlyContinue }
  return $p.ExitCode
}
function Clean-All {
  Redirect-Off
  $un = Get-ChildItem $installDir -Filter 'Uninstall*.exe' -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($un) { Start-Process $un.FullName -ArgumentList '/S' -Wait | Out-Null }
  Get-ChildItem (Split-Path $installDir) -Filter 'hak-p0b*' -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
  Remove-Item (Join-Path $stateRoot 'setup-transaction') -Recurse -Force -ErrorAction SilentlyContinue
  Remove-Item (Join-Path $stateRoot 'setup-*.txt') -Force -ErrorAction SilentlyContinue
}
function Install-Official-Normal {
  Redirect-Off
  $code = Run-Setup $Official 'official-normal'
  if ($code -ne 0) { throw "Official install on normal Desktop failed: $code" }
}
try {
  Seed-Data
  $dataBefore = Hash-Data

  # ---- Candidate clean install: reference payload hash ----
  Redirect-Off
  $code = Run-Setup $Candidate 'ref-candidate'
  $candHash = App-Hash
  Record 'U-ref-candidate-payload' ($code -eq 0 -and $candHash) "exit=$code exe=$candHash"
  Clean-All

  # ---- A. In-place update official -> candidate, Desktop redirected ----
  Install-Official-Normal
  $officialHash = App-Hash
  Record 'U-official-installed' ($officialHash -ne '' -and $officialHash -ne $candHash) "official exe=$officialHash"
  Redirect-On
  [IO.File]::WriteAllText($sentinel, 'user file')
  $code = Run-Setup $Candidate 'update'
  Record 'U-update-exit' ($code -eq 0) "exit=$code"
  Record 'U-update-payload-replaced' ((App-Hash) -eq $candHash) "exe now=$(App-Hash)"
  Record 'U-update-startmenu' ([bool](Start-Link)) "Start Menu: $(Start-Link)"
  Record 'U-update-junction-untouched' (Junction-Untouched) 'sentinel intact, nothing created through junction'
  Record 'U-update-data-intact' ((Hash-Data) -eq $dataBefore) 'synthetic SQLite/installId/licence files unchanged'
  Record 'U-update-no-leftovers' ((Leftovers) -eq 0 -and -not (Test-Path $journal)) "stage dirs=$(Leftovers) journal=$(Test-Path $journal)"
  Clean-All

  # ---- B. Interrupted update, then re-run ----
  foreach ($phase in @('staging','activating')) {
    Install-Official-Normal
    Redirect-On
    [IO.File]::WriteAllText($sentinel, 'user file')
    $p = Start-Process $Candidate -ArgumentList '/S',"/D=$installDir" -PassThru
    $observed = ''
    $sw = [Diagnostics.Stopwatch]::StartNew()
    while (-not $p.HasExited -and $sw.Elapsed.TotalSeconds -lt 180 -and -not $observed) {
      $stage = Get-ChildItem (Split-Path $installDir) -Filter 'hak-p0b.hak-stage-*' -ErrorAction SilentlyContinue | Where-Object Name -notmatch '\.old$' | Select-Object -First 1
      $text = if (Test-Path $journal) { try { [IO.File]::ReadAllText($journal) } catch { '' } } else { '' }
      if ($phase -eq 'staging' -and $stage) { $observed = 'staging' }
      if ($phase -eq 'activating' -and $text -match '"phase"\s*:\s*"activating"') { $observed = 'activating' }
      Start-Sleep -Milliseconds 20
    }
    if ($observed) { & taskkill.exe /T /F /PID $p.Id | Out-Null }
    $p.WaitForExit()
    $killedExit = $p.ExitCode
    $journalAfterKill = Test-Path $journal
    Record "I-$phase-interrupted" ([bool]$observed) "killed at observed phase=[$observed] exit=$killedExit journalLeft=$journalAfterKill (FAIL means the window was missed, not a product defect)"
    $code = Run-Setup $Candidate "rerun-$phase"
    Record "I-$phase-rerun-exit" ($code -eq 0) "exit=$code"
    Record "I-$phase-rerun-payload" ((App-Hash) -eq $candHash) "exe=$(App-Hash)"
    Record "I-$phase-rerun-startmenu" ([bool](Start-Link)) "Start Menu: $(Start-Link)"
    Record "I-$phase-rerun-junction-untouched" (Junction-Untouched) 'sentinel intact'
    Record "I-$phase-rerun-data-intact" ((Hash-Data) -eq $dataBefore) 'synthetic data unchanged'
    Record "I-$phase-rerun-clean" ((Leftovers) -eq 0 -and -not (Test-Path $journal)) "stage dirs=$(Leftovers) journal=$(Test-Path $journal)"
    Clean-All
  }
} finally {
  Redirect-Off
  $results | ConvertTo-Json | Set-Content (Join-Path $Evidence 'update-interrupt-results.json')
}
if ($results | Where-Object result -eq 'FAIL') { throw 'Update/interrupt scenario has failures' }
