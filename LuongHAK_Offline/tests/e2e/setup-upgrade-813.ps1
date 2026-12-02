param(
  [Parameter(Mandatory)][string]$Candidate,
  [Parameter(Mandatory)][string]$Previous,
  [Parameter(Mandatory)][string]$OutDir
)
$ErrorActionPreference = 'Stop'
$guard = Join-Path $env:LOCALAPPDATA 'HAK\LuongOffline\setup-running.lock'
$root = Join-Path $env:RUNNER_TEMP 'hak-windows-qa-813'
$installDir = Join-Path $root 'Tinh Luong HAK'
$profile = Join-Path $root 'synthetic-profile'
$database = Join-Path $profile 'data.sqlite'
$appExe = Join-Path $installDir 'Tinh Luong HAK.exe'
$asar = Join-Path $installDir 'resources\app.asar'
$results = [System.Collections.Generic.List[Object]]::new()
$env:HAK_USER_DATA = $profile
$env:HAK_LICENSE_DIR = Join-Path $root 'fixture-license-isolation'
New-Item -ItemType Directory -Force $root,$OutDir | Out-Null
. (Join-Path $PSScriptRoot 'setup-gui.ps1') -Setup $Candidate -OutDir $OutDir -FunctionsOnly

function Check($condition, [string]$message) {
  if (-not $condition) { throw $message }
}

function Case([string]$id, [scriptblock]$probe) {
  try {
    $details = & $probe
    $results.Add([pscustomobject]@{ id = $id; result = 'PASS'; detail = $details })
    Write-Host "PASS $id $details"
  } catch {
    $results.Add([pscustomobject]@{ id = $id; result = 'FAIL'; detail = $_.ToString() })
    Write-Host "FAIL $id $_"
  }
  $results | ConvertTo-Json -Depth 5 | Set-Content (Join-Path $OutDir 'results.json') -Encoding utf8
}

function Hash([string]$file) { (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash }

function InstalledVersion {
  (Get-Item -LiteralPath $appExe).VersionInfo.ProductVersion
}

function Silent-Setup([string]$file) {
  $p = Start-Process -FilePath $file -ArgumentList "/S /D=$installDir" -PassThru
  if (-not $p.WaitForExit(240000)) { $p.Kill(); throw 'Silent Setup timeout' }
  return $p.ExitCode
}

function Await-SetupMarker($p) {
  for ($i = 0; $i -lt 60; $i++) {
    if ((Test-Path -LiteralPath $guard) -and (Controls $p.Id)) { return }
    Check (-not $p.HasExited) 'Setup exited before creating its guard and wizard'
    Start-Sleep -Milliseconds 250
  }
  throw 'Setup never showed a wizard with its guard present'
}

function Probe-Abort([string]$mode) {
  $beforeAsar = Hash $asar
  $beforeDb = Hash $database
  $p = Start-Process -FilePath $Setup -ArgumentList "/D=$installDir" -PassThru
  try {
    Await-SetupMarker $p
    if ($mode -eq 'kill') {
      Shot 'abrupt-stop-before-terminate'
      $p.Kill()
    } else {
      Shot 'cancel-before-click'
      for ($i = 0; $i -lt 24 -and -not $p.HasExited; $i++) {
        $buttons = @(Controls $p.Id | Where-Object { $_.Cls -eq 'Button' -and $_.On })
        $cancel = $buttons | Where-Object { $_.Text -match '^&?(Yes|Có)$' } | Select-Object -First 1
        if (-not $cancel) { $cancel = $buttons | Where-Object { $_.Text -match '^&?(Cancel|Hủy)' } | Select-Object -First 1 }
        if ($cancel) { Click $cancel }
        Start-Sleep -Milliseconds 600
      }
    }
    Check ($p.WaitForExit(3000)) "Setup $mode did not exit"
    Check ((Hash $asar) -eq $beforeAsar -and (Hash $database) -eq $beforeDb) "Setup $mode changed executable payload or SQLite data before install"
    Check (-not (Test-Path -LiteralPath $guard)) "Setup $mode left setup-running.lock after process exit; guarded writes remain blocked"
    'Setup exited and released guard; app.asar and SQLite unchanged'
  } finally {
    if (-not $p.HasExited) { $p.Kill(); [void]$p.WaitForExit(3000) }
  }
}

$exitCode = Silent-Setup $Previous
Check ($exitCode -eq 0 -and (InstalledVersion) -match '^2\.1\.38(\.|$)') "Stable setup did not install 2.1.38 (exit $exitCode)"

Case 'TC-64-Stable-app-writing-while-Setup-starts' {
  node (Join-Path $PSScriptRoot 'setup-overlap-813.cjs') $appExe $Candidate $profile (Join-Path $OutDir 'simultaneous-write.json') | Out-Host
  Check ($LASTEXITCODE -eq 0) "Installed-app overlap probe exited $LASTEXITCODE"
  'Setup refused while the previous release was running and its real IPC committed writes'
}

Case 'TC-30-Cancel-GUI-before-install' { Probe-Abort 'cancel' }

Case 'TC-66-LU-24-Real-stable-to-candidate-GUI' {
  $before = Hash $database
  Run-Setup 'TC-66-production-2138-to-813' $installDir '' 'update' | Out-Host
  Check ((InstalledVersion) -match '^2\.1\.41(\.|$)') 'Upgrade did not install candidate 2.1.41'
  Check ((Hash $database) -eq $before) 'Interactive update changed the staged SQLite file before activation'
  'Upgraded real v2.1.38 to pinned #813 and verified the SQLite file before production activation'
}

Case 'Repair-same-version-reinstall-application-file' {
  $before = Hash $database
  $expected = Hash $asar
  Move-Item -LiteralPath $asar -Destination (Join-Path $root 'app.asar.original')
  $code = Silent-Setup $Candidate
  Check ($code -eq 0 -and (Hash $asar) -eq $expected) "Reinstall failed to restore package (exit $code)"
  Check ((Hash $database) -eq $before) 'Same-version reinstall changed staged SQLite'
  'Silent same-version reinstall restored app.asar; SQLite unchanged'
}

Case 'TC-30-Uninstall-and-reinstall-preserves-fixture' {
  $before = Hash $database
  $uninstaller = Get-ChildItem -LiteralPath $installDir -Filter 'Uninstall*.exe' | Select-Object -First 1
  Check ($null -ne $uninstaller) 'Uninstaller absent'
  $p = Start-Process -FilePath $uninstaller.FullName -ArgumentList "/S _?=$installDir" -PassThru
  Check ($p.WaitForExit(120000) -and $p.ExitCode -eq 0 -and -not (Test-Path -LiteralPath $appExe)) 'Silent uninstall failed'
  Check ((Hash $database) -eq $before) 'Uninstall changed staged SQLite'
  $code = Silent-Setup $Candidate
  Check ($code -eq 0 -and (InstalledVersion) -match '^2\.1\.41(\.|$)') "Reinstall failed (exit $code)"
  Check ((Hash $database) -eq $before) 'Reinstall changed staged SQLite'
  'Pinned candidate uninstalled and reinstalled; SQLite unchanged'
}

Case 'TC-64-Forced-stop-releases-Setup-guard' { Probe-Abort 'kill' }

if ($results.Where({ $_.result -eq 'FAIL' }).Count) { exit 1 }
