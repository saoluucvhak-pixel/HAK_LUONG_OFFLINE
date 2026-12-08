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
# Payload identity of the installed program: SHA-256 of resources\app.asar (the application code), the uninstaller
# and the application exe. app.asar is compared with a clean install of the candidate EXE made on the same runner.
function Payload([string]$name) {
  $f = switch ($name) { 'asar' { Join-Path $installDir 'resources\app.asar' } 'uninstaller' { (Get-ChildItem $installDir -Filter 'Uninstall*.exe' -ErrorAction SilentlyContinue | Select-Object -First 1).FullName } 'exe' { (App-Exe).FullName } }
  if ($f -and (Test-Path $f)) { (Get-FileHash $f -Algorithm SHA256).Hash } else { '' }
}
function Payload-Id { 'asar=' + (Payload 'asar') + ' uninstaller=' + (Payload 'uninstaller') + ' exe=' + (Payload 'exe') }
function Start-Link {
  $programs = (& $ps5 -NoProfile -Command "[Environment]::GetFolderPath('Programs')").Trim()
  Get-ChildItem $programs -Recurse -Filter *.lnk -ErrorAction SilentlyContinue | Where-Object { $_.Name -match 'L.{1,3}ng HAK|Tinh Luong' } | Select-Object -First 1 -ExpandProperty FullName
}
function Link-Targets([string]$l) {
  # Two independent readers; the Shell reader resolves through the shell like Explorer does.
  $w = ''; $sh = ''
  try { $w = (New-Object -ComObject WScript.Shell).CreateShortcut($l).TargetPath } catch { $w = "ERR:" + $_.Exception.Message }
  try { $f = (New-Object -ComObject Shell.Application).NameSpace((Split-Path $l)).ParseName((Split-Path $l -Leaf)); $sh = $f.GetLink.Path } catch { $sh = "ERR:" + $_.Exception.Message }
  [pscustomobject]@{ wscript = $w; shell = $sh; size = (Get-Item -LiteralPath $l).Length }
}
function Start-Target {
  $l = Start-Link
  if (-not $l) { return '' }
  $t = Link-Targets $l
  if ($t.wscript) { $t.wscript } else { $t.shell }
}
function Start-Correct { $t = Start-Target; [bool]$t -and ($t -ieq (App-Exe).FullName) }
function Tree-Snapshot([string]$dir) {
  (Get-ChildItem $dir -Recurse -Force -ErrorAction SilentlyContinue | Sort-Object FullName | ForEach-Object {
    $_.FullName.Substring($dir.Length) + '|' + $(if ($_.PSIsContainer) { 'dir' } else { (Get-FileHash $_.FullName -Algorithm SHA256).Hash })
  }) -join "`n"
}
function Junction-Untouched { (Tree-Snapshot $oneDriveTarget) -ceq $script:junctionBefore }
function Junction-Untouched-OLD { (Test-Path $sentinel) -and ((Get-Content $sentinel -Raw) -eq 'user file') -and -not (Get-ChildItem $oneDriveTarget -Recurse -Filter *.lnk | Where-Object { $_.Name -ne 'Tính Lương HAK.lnk' }) }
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
  $candHash = Payload-Id
  Record 'U-ref-candidate-payload' ($code -eq 0 -and $candHash -match 'asar=[0-9A-F]{64} uninstaller=[0-9A-F]{64} exe=[0-9A-F]{64}') "exit=$code payload=[$candHash]"
  Clean-All

  # ---- A. In-place update official -> candidate, Desktop redirected ----
  Install-Official-Normal
  $officialHash = Payload-Id
  Record 'U-official-asar-info' $true "official asar equals candidate asar: $((Payload 'asar') -eq ($candHash -replace '^asar=([0-9A-F]+) .*','$1')) (informational)"
  $offLink = Start-Link
  Record 'U-official-startmenu-diagnostic' $true ("official Start Menu lnk=[$offLink] " + $(if ($offLink) { (Link-Targets $offLink | ConvertTo-Json -Compress) } else { 'none' }) + " exe=$((App-Exe).FullName) (informational baseline)")
  Record 'U-official-installed' ($officialHash -match 'asar=[0-9A-F]{64}' -and $officialHash -ne $candHash) "official payload=[$officialHash]"
  Redirect-On
  [IO.File]::WriteAllText($sentinel, 'user file'); $script:junctionBefore = Tree-Snapshot $oneDriveTarget
  $code = Run-Setup $Candidate 'update'
  Record 'U-update-exit' ($code -eq 0) "exit=$code"
  Record 'U-update-payload-replaced' ((Payload-Id) -eq $candHash) "payload now=[$(Payload-Id)]"
  Record 'U-update-startmenu' (Start-Correct) ("Start Menu: $(Start-Link) -> " + (Link-Targets (Start-Link) | ConvertTo-Json -Compress) + " expected=$((App-Exe).FullName)")
  Record 'U-update-junction-untouched' (Junction-Untouched) 'sentinel intact, nothing created through junction'
  Record 'U-update-data-intact' ((Hash-Data) -eq $dataBefore) 'synthetic SQLite/installId/licence files unchanged'
  Record 'U-update-no-leftovers' ((Leftovers) -eq 0 -and -not (Test-Path $journal)) "stage dirs=$(Leftovers) journal=$(Test-Path $journal)"
  Clean-All

  # ---- B. Interrupted update, then re-run ----
  foreach ($phase in @('staging','activating')) {
    Install-Official-Normal
    Redirect-On
    [IO.File]::WriteAllText($sentinel, 'user file'); $script:junctionBefore = Tree-Snapshot $oneDriveTarget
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
    $phaseAfterKill = ''
    if ($journalAfterKill) { try { $phaseAfterKill = (ConvertFrom-Json -InputObject ([IO.File]::ReadAllText($journal))).phase } catch { $phaseAfterKill = 'unreadable' } }
    Record "I-$phase-stopped-at-phase" ($observed -eq $phase -and $killedExit -ne 0 -and $phaseAfterKill -eq $phase) "observed=[$observed] exit=$killedExit journalLeft=$journalAfterKill journalPhase=[$phaseAfterKill] (all three must match the intended phase)"
    $code = Run-Setup $Candidate "rerun-$phase"
    Record "I-$phase-rerun-exit" ($code -eq 0) "exit=$code"
    Record "I-$phase-rerun-payload" ((Payload-Id) -eq $candHash) "payload=[$(Payload-Id)]"
    Record "I-$phase-rerun-startmenu" (Start-Correct) "Start Menu: $(Start-Link) -> $(Start-Target)"
    Record "I-$phase-rerun-junction-untouched" (Junction-Untouched) 'sentinel intact'
    Record "I-$phase-rerun-data-intact" ((Hash-Data) -eq $dataBefore) 'synthetic data unchanged'
 Record "I-$phase-rerun-journal-cleaned" (-not (Test-Path $journal)) 'journal removed after recovery'
    Record "I-$phase-rerun-clean" ((Leftovers) -eq 0 -and -not (Test-Path $journal)) "stage dirs=$(Leftovers) journal=$(Test-Path $journal)"
    Clean-All
  }
} finally {
  Redirect-Off
  $results | ConvertTo-Json | Set-Content (Join-Path $Evidence 'update-interrupt-results.json')
}
if ($results | Where-Object result -eq 'FAIL') { throw 'Update/interrupt scenario has failures' }
