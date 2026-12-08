# Exercises the actual Setup journal helper with isolated registry/NTFS/shortcut fixtures.
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:OS -ne 'Windows_NT') {
  throw 'This Setup journal fixture requires an isolated GitHub-hosted Windows runner'
}
$id = [Guid]::NewGuid().ToString('N')
$root = Join-Path $env:RUNNER_TEMP "hak-setup-journal-$id"
$stateRoot = Join-Path $root 'license-state'
$txn = Join-Path $stateRoot 'setup-transaction'
$journal = Join-Path $txn 'journal.json'
$target = Join-Path $root 'install'
$stage = $target + '.hak-stage-99999'
$backup = $stage + '.old'
$exe = "hak-journal-fixture-$id.exe"
$uninstall = "uninstall-fixture.exe"
$installKey = "Software\HAK-QA-Journal-$id"
$uninstallKey = $installKey + '-Uninstall'
$desktop = [Environment]::GetFolderPath('DesktopDirectory')
$link = Join-Path $desktop "hak-journal-fixture-$id.lnk"
$junction = Join-Path $desktop "hak-journal-junction-$id"
$separateDir = Join-Path $root 'separate-shortcut-directory'
$separateLink = Join-Path $separateDir 'fixture.lnk'
$pending = Join-Path $stateRoot 'install-pending'
$helper = Join-Path $root 'setup-transaction.ps1'
$ps = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
$mutex = $null

function Check($condition, [string]$description) {
  if (-not $condition) { throw $description }
}
function Read-Text([string]$file) { [IO.File]::ReadAllText($file) }
function Put-Text([string]$file, [string]$content) { [IO.File]::WriteAllText($file, $content) }

function Run-Transaction([string]$action, [int]$expectedExit = 0, [string]$targetArgument = $target, [string]$stageArgument = $stage) {
  & $ps -NoLogo -NoProfile -NonInteractive -ExecutionPolicy RemoteSigned -File $helper -Action $action -StateRoot $stateRoot -Target $targetArgument -Stage $stageArgument -InstallMode CurrentUser -Enrollment update -InstallKey $installKey -UninstallKey $uninstallKey -Executable $exe -Uninstaller $uninstall -ExpectedVersion 2.1.43 -OldDesktop $link -NewDesktop $link
  Check ($LASTEXITCODE -eq $expectedExit) "$action exit $LASTEXITCODE; expected $expectedExit"
}

function Seed-Old {
  [void][IO.Directory]::CreateDirectory((Join-Path $target 'resources'))
  Put-Text (Join-Path $target $exe) 'old exe'
  Put-Text (Join-Path $target $uninstall) 'old uninstaller'
  Put-Text (Join-Path $target 'resources/app.asar') 'old asar'
  [void][IO.Directory]::CreateDirectory($stateRoot)
  Put-Text $pending 'new'
  [void][IO.Directory]::CreateDirectory($desktop)
  Put-Text $link 'old shortcut'
  [void](New-Item -Path "HKCU:\$installKey" -Force)
  Set-ItemProperty -Path "HKCU:\$installKey" -Name InstallLocation -Value $target
  [void](New-Item -Path "HKCU:\$uninstallKey" -Force)
  Set-ItemProperty -Path "HKCU:\$uninstallKey" -Name DisplayVersion -Value '2.1.38'
}

function Seed-Stage {
  [void][IO.Directory]::CreateDirectory((Join-Path $stage 'resources'))
  Put-Text (Join-Path $stage $exe) 'new exe'
  Put-Text (Join-Path $stage $uninstall) 'new uninstaller'
  Put-Text (Join-Path $stage 'resources/app.asar') 'new asar'
  $files = @{}
  foreach ($relative in @($exe, 'resources/app.asar')) {
    $files[$relative] = (Get-FileHash -LiteralPath (Join-Path $stage $relative) -Algorithm SHA256).Hash.ToLowerInvariant()
  }
  $manifest = Join-Path $stage 'hak-payload.json'
  Put-Text $manifest ((@{version=1; files=$files} | ConvertTo-Json -Compress))
}

function Set-InstallerHashes {
  Seed-Stage
  $manifest = Join-Path $stage 'hak-payload.json'
  Put-Text (Join-Path $root 'hak-setup-payload.sha256') ((Get-FileHash $manifest -Algorithm SHA256).Hash.ToLowerInvariant())
  Put-Text (Join-Path $root 'hak-uninstaller.sha256') ((Get-FileHash (Join-Path $stage $uninstall) -Algorithm SHA256).Hash.ToLowerInvariant())
  # Keep the serialized fixture manifest byte-for-byte stable after Reset/Prepare.
  $script:fixtureManifest = Read-Text $manifest
  [IO.Directory]::Delete($stage, $true)
}

function Assert-Old([string]$phase) {
  Check ((Read-Text (Join-Path $target 'resources/app.asar')) -eq 'old asar') "$phase changed previous ASAR"
  Check ((Read-Text $pending) -eq 'new') "$phase changed pending activation"
  Check ((Read-Text $link) -eq 'old shortcut') "$phase changed prior shortcut"
  Check ((Get-ItemProperty "HKCU:\$uninstallKey" DisplayVersion).DisplayVersion -eq '2.1.38') "$phase changed prior registry"
  Check (-not (Test-Path -LiteralPath $journal)) "$phase left an unfinished journal"
}

function Assert-OldProgram([string]$phase) {
  Check ((Read-Text (Join-Path $target 'resources/app.asar')) -eq 'old asar') "$phase changed previous ASAR"
  Check ((Read-Text $pending) -eq 'new') "$phase changed pending activation"
  Check ((Get-ItemProperty "HKCU:\$uninstallKey" DisplayVersion).DisplayVersion -eq '2.1.38') "$phase changed prior registry"
  Check (-not (Test-Path -LiteralPath $journal)) "$phase left an unfinished journal"
}

try {
  [void][IO.Directory]::CreateDirectory($root)
  Copy-Item -LiteralPath (Join-Path $PSScriptRoot '../../build/setup-transaction.ps1') -Destination $helper
  $mutex = [Threading.Mutex]::new($false, 'Global\HAK_LuongOffline_Setup_Mutex')
  Seed-Old
  Set-InstallerHashes
  [void][IO.Directory]::CreateDirectory($txn)
  [void][IO.Directory]::CreateDirectory($stage)
  $evidence = Join-Path $stage 'fixture.txt'
  Put-Text $evidence 'keep staging evidence'
  foreach ($invalid in @('null', '[]', '{')) {
    Put-Text $journal $invalid
    Run-Transaction Recover 1
    Run-Transaction Prepare 1
    Check ((Read-Text $journal) -ceq $invalid) 'Invalid journal content changed'
    Check ((Read-Text $evidence) -eq 'keep staging evidence') 'Invalid journal lost staging evidence'
  }
  $large = [IO.File]::OpenWrite($journal)
  try { $large.SetLength(16MB + 1) } finally { $large.Dispose() }
  Run-Transaction Recover 1
  Check ((Get-Item -LiteralPath $journal).Length -eq (16MB + 1)) 'Oversized journal changed'
  Check ((Read-Text $evidence) -eq 'keep staging evidence') 'Oversized journal lost staging evidence'
  [IO.File]::Delete($journal)
  [IO.Directory]::Delete($stage, $true)
  Assert-Old 'invalid journal rejection'

  Run-Transaction Prepare
  Put-Text (Join-Path $stage 'partial.bin') 'interrupted extraction'
  Run-Transaction Recover
  Assert-Old 'staging recovery'
  Check (-not (Test-Path -LiteralPath $stage)) 'staging recovery left disposable files'

  Run-Transaction Prepare
  Seed-Stage
  Put-Text (Join-Path $stage 'hak-payload.json') $fixtureManifest
  Put-Text (Join-Path $stage $uninstall) 'corrupted uninstaller'
  Run-Transaction Verify 1
  Run-Transaction Recover
  Assert-Old 'failed uninstaller verification'

  Run-Transaction Prepare
  Seed-Stage
  Put-Text (Join-Path $stage 'hak-payload.json') $fixtureManifest
  Run-Transaction Verify
  Run-Transaction Activate
  Check ((Read-Text $pending) -eq 'update') 'cutover did not persist enrollment state'
  Check ((Read-Text (Join-Path $target 'resources/app.asar')) -eq 'new asar') 'cutover did not select the verified payload'
  Put-Text $link 'new shortcut'
  Set-ItemProperty -Path "HKCU:\$uninstallKey" -Name DisplayVersion -Value '2.1.43'
  $validCutover = Read-Text $journal
  [void][IO.Directory]::CreateDirectory($separateDir)
  Put-Text $separateLink 'unrelated shortcut fixture'
  [void](New-Item -ItemType Junction -Path $junction -Target $separateDir)
  $invalidMetadata = @(
    { param($j) $j.links[0].path = Join-Path $root 'outside.lnk' },
    { param($j) $j.links[0].snapshot = 'not base64' },
    { param($j) $j.pending = 'not base64' },
    { param($j) $j.installMeta.values[0].kind = 'Unknown' },
    { param($j) $j.uninstallMeta.values[0].kind = 'Binary'; $j.uninstallMeta.values[0].value = @(256) }
  )
  foreach ($mutate in $invalidMetadata) {
    $invalid = ConvertFrom-Json -InputObject $validCutover
    & $mutate $invalid
    $invalidText = ConvertTo-Json -InputObject $invalid -Depth 12 -Compress
    Put-Text $journal $invalidText
    Run-Transaction Recover 1
    Check ((Read-Text $journal) -ceq $invalidText) 'Invalid activating journal bytes changed'
    Check ((Read-Text (Join-Path $target 'resources/app.asar')) -eq 'new asar') 'Invalid activating journal moved the target'
    Check ((Read-Text (Join-Path $backup 'resources/app.asar')) -eq 'old asar') 'Invalid activating journal moved the backup'
    Check (-not (Test-Path -LiteralPath $stage)) 'Invalid activating journal changed staging'
    Check ((Read-Text $pending) -eq 'update') 'Invalid activating journal changed activation metadata'
    Check ((Read-Text $link) -eq 'new shortcut') 'Invalid activating journal changed the shortcut'
    Check ((Read-Text $separateLink) -eq 'unrelated shortcut fixture') 'Invalid activating journal changed an unrelated shortcut'
    Check ((Get-ItemProperty "HKCU:\$uninstallKey" DisplayVersion).DisplayVersion -eq '2.1.43') 'Invalid activating journal changed registry metadata'
  }
  # A Desktop shortcut that now traverses a junction is optional: recovery skips it (never reads, writes or
  # deletes through the junction), logs the reason and still restores the program tree, registry and pending state.
  $linkedMetadata = ConvertFrom-Json -InputObject $validCutover
  $linkedMetadata.links[0].path = Join-Path $junction 'fixture.lnk'
  Put-Text $journal (ConvertTo-Json -InputObject $linkedMetadata -Depth 12 -Compress)
  Run-Transaction Recover
  Check ((Read-Text $separateLink) -eq 'unrelated shortcut fixture') 'Recovery touched a shortcut through a junction'
  Check ((Read-Text (Join-Path $stateRoot 'setup-shortcut-log.txt')) -match 'Skipped optional Desktop shortcut') 'Recovery did not log the skipped Desktop shortcut'
  Assert-OldProgram 'junction-skipping recovery'
  Check ((Read-Text $link) -eq 'new shortcut') 'Junction-skipping recovery changed the unrelated direct shortcut'
  Remove-Item -LiteralPath (Join-Path $stateRoot 'setup-shortcut-log.txt') -Force
  Put-Text $link 'old shortcut'
  Set-ItemProperty -Path "HKCU:\$uninstallKey" -Name DisplayVersion -Value '2.1.38'
  Run-Transaction Prepare
  Seed-Stage
  Put-Text (Join-Path $stage 'hak-payload.json') $fixtureManifest
  Run-Transaction Activate
  Put-Text $journal $validCutover
  Run-Transaction Recover
  Assert-Old 'activating recovery'

  # P0 (2.1.44 on OneDrive-redirected Desktop): Activate must not fail because the Desktop path is linked.
  # The linked Desktop shortcut is skipped and logged; the program tree is still replaced and nothing is
  # read, created, changed or deleted through the junction. A valid Start Menu shortcut stays journaled.
  $startLink = Join-Path ([Environment]::GetFolderPath('Programs')) "hak-journal-fixture-$id.lnk"
  Put-Text $startLink 'old start menu shortcut'
  $junctionLink = Join-Path $junction 'fixture.lnk'
  Run-Transaction Prepare
  Seed-Stage
  Put-Text (Join-Path $stage 'hak-payload.json') $fixtureManifest
  & $ps -NoLogo -NoProfile -NonInteractive -ExecutionPolicy RemoteSigned -File $helper -Action Activate -StateRoot $stateRoot -Target $target -Stage $stage -InstallMode CurrentUser -Enrollment update -InstallKey $installKey -UninstallKey $uninstallKey -Executable $exe -Uninstaller $uninstall -ExpectedVersion 2.1.43 -OldStart $startLink -NewStart $startLink -OldDesktop $junctionLink -NewDesktop $junctionLink
  Check ($LASTEXITCODE -eq 0) "Activate with a linked Desktop path exit $LASTEXITCODE; expected 0"
  Check ((Read-Text (Join-Path $target 'resources/app.asar')) -eq 'new asar') 'Linked Desktop path blocked the program cutover'
  Check ((Read-Text $separateLink) -eq 'unrelated shortcut fixture') 'Activate touched a shortcut through a junction'
  $linkedJournal = ConvertFrom-Json -InputObject (Read-Text $journal)
  Check (@($linkedJournal.links).Count -eq 1 -and $linkedJournal.links[0].path -eq $startLink) 'Journal must keep only the valid Start Menu shortcut'
  Check ((Read-Text (Join-Path $stateRoot 'setup-shortcut-log.txt')) -match [regex]::Escape($junctionLink)) 'Skipped Desktop shortcut was not logged'
  Run-Transaction Recover
  Check ((Read-Text $startLink) -eq 'old start menu shortcut') 'Recovery did not restore the valid Start Menu shortcut'
  Check ((Read-Text $separateLink) -eq 'unrelated shortcut fixture') 'Recovery touched a shortcut through a junction'
  Remove-Item -LiteralPath $startLink -Force
  Remove-Item -LiteralPath (Join-Path $stateRoot 'setup-shortcut-log.txt') -Force
  Assert-Old 'linked Desktop path recovery'

  Run-Transaction Prepare
  Seed-Stage
  Put-Text (Join-Path $stage 'hak-payload.json') $fixtureManifest
  Run-Transaction Activate
  # Recreate the persisted journal/layout after old->backup and before stage->target.
  [IO.Directory]::Move($target, $stage)
  Run-Transaction Recover
  Assert-Old 'rename-gap recovery'

  # Windows may return a short alias for TEMP. Use a deterministic alternate
  # spelling here to exercise the same normalization in every Setup phase.
  [void][IO.Directory]::CreateDirectory((Join-Path $root 'alias'))
  $aliasTarget = $root + '\alias\..\install'
  $aliasStage = $aliasTarget + '.hak-stage-99999'
  Set-ItemProperty -Path "HKCU:\$installKey" -Name InstallLocation -Value $aliasTarget
  Run-Transaction Prepare -targetArgument $aliasTarget -stageArgument $aliasStage
  Seed-Stage
  Put-Text (Join-Path $stage 'hak-payload.json') $fixtureManifest
  Run-Transaction Verify -targetArgument $aliasTarget -stageArgument $aliasStage
  Run-Transaction Activate -targetArgument $aliasTarget -stageArgument $aliasStage
  Set-ItemProperty -Path "HKCU:\$uninstallKey" -Name DisplayVersion -Value '2.1.43'
  Run-Transaction Commit -targetArgument $aliasTarget -stageArgument $aliasStage
  Run-Transaction Recover
  Check ((Read-Text (Join-Path $target 'resources/app.asar')) -eq 'new asar') 'committed payload regressed'
  Check (-not (Test-Path -LiteralPath $backup)) 'committed backup remained'
  Check (-not (Test-Path -LiteralPath $journal)) 'committed journal remained'
  Write-Host 'PASS Setup journal: staging, hash failure, cutover, rename gap, metadata restore and commit through a Windows path alias'
} finally {
  if ($mutex) { $mutex.Dispose() }
  Remove-Item "HKCU:\$installKey","HKCU:\$uninstallKey" -Recurse -Force -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath $link -Force -ErrorAction SilentlyContinue
  if ([IO.Directory]::Exists($junction)) { [IO.Directory]::Delete($junction) }
  Remove-Item -LiteralPath $root -Recurse -Force -ErrorAction SilentlyContinue
}
