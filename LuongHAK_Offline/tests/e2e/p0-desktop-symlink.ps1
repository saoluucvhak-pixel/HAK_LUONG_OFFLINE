# P0 (2.1.44) - Desktop is a directory SYMLINK (not a junction). In-place upgrade official 2.1.44 -> candidate, then uninstall.
# Isolated GitHub-hosted runner / marked QA VM only. Synthetic data only. Never falls back to a junction.
param([Parameter(Mandatory)][string]$Official,[Parameter(Mandatory)][string]$Candidate,[Parameter(Mandatory)][string]$Evidence)
$ErrorActionPreference = 'Stop'
$hostedRunner = ($env:GITHUB_ACTIONS -eq 'true' -and $env:RUNNER_ENVIRONMENT -eq 'github-hosted')
$qaVm = ($env:HAK_QA_ISOLATED_VM -eq '1' -and (Test-Path 'C:\HAK_QA_ISOLATED_VM.marker'))
if ($env:OS -ne 'Windows_NT' -or -not ($hostedRunner -or $qaVm)) { throw 'Isolated GitHub-hosted runner or marked QA VM required' }
if (-not $env:RUNNER_TEMP) { $env:RUNNER_TEMP = $env:TEMP }
[void][IO.Directory]::CreateDirectory($Evidence)
$results = [Collections.Generic.List[object]]::new()
function Record([string]$id,[string]$res,[string]$detail) { $results.Add([pscustomobject]@{ id=$id; result=$res; detail=$detail }); Write-Host ("{0} {1} - {2}" -f $res,$id,$detail) }
function Ok([string]$id,[bool]$ok,[string]$detail) { Record $id $(if($ok){'PASS'}else{'FAIL'}) $detail }
$stateRoot = Join-Path $env:LOCALAPPDATA 'HAK\LuongOffline'
$shell = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders'
$shell2 = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\Shell Folders'
$origDesktop = (Get-ItemProperty $shell).Desktop
$linkRoot = Join-Path $env:USERPROFILE 'OneDriveFake'
$target = Join-Path $env:RUNNER_TEMP 'symlink-backing-desktop'
$linkPath = Join-Path $linkRoot 'Desktop'
$installDir = Join-Path $env:LOCALAPPDATA 'Programs\hak-p0'
$sentinel = Join-Path $target 'Tính Lương HAK.lnk'
function Use-Desktop([string]$path) { Set-ItemProperty $shell -Name Desktop -Value $path -Type ExpandString; Set-ItemProperty $shell2 -Name Desktop -Value $path }
function Run-Setup([string]$exe,[string]$name) {
  $p = Start-Process $exe -ArgumentList '/S',"/D=$installDir" -PassThru -Wait
  foreach ($f in 'setup-transaction-error.txt','setup-shortcut-log.txt','setup-shortcut-skip-nsis.txt') { Copy-Item (Join-Path $stateRoot $f) (Join-Path $Evidence "$name-$f") -ErrorAction SilentlyContinue }
  Remove-Item (Join-Path $stateRoot 'setup-transaction-error.txt') -Force -ErrorAction SilentlyContinue
  return $p.ExitCode
}
function Seed-Data {
  foreach ($d in @((Join-Path $env:APPDATA 'luong-hak'), $stateRoot)) { [void][IO.Directory]::CreateDirectory($d) }
  [IO.File]::WriteAllBytes((Join-Path $env:APPDATA 'luong-hak\data.sqlite'), [byte[]](1..255))
  [IO.File]::WriteAllText((Join-Path $stateRoot 'installId'), [Guid]::NewGuid().ToString())
  [IO.File]::WriteAllText((Join-Path $stateRoot 'license.fixture'), 'licence-fixture-not-a-secret')
}
function Hash-Dir([string]$dir) { $o=[ordered]@{}; if (Test-Path $dir) { Get-ChildItem $dir -Recurse -Force -File -ErrorAction SilentlyContinue | Sort-Object FullName | ForEach-Object { $o[$_.FullName.Substring($dir.Length)] = (Get-FileHash $_.FullName -Algorithm SHA256).Hash } }; ($o | ConvertTo-Json -Compress) }
function Hash-Named([string]$dir) { $o=[ordered]@{}; foreach ($n in 'data.sqlite','installId','license.fixture') { $f=Join-Path $dir $n; if (Test-Path $f) { $o[$n]=(Get-FileHash $f -Algorithm SHA256).Hash } }; ($o | ConvertTo-Json -Compress) }
function Snap { (Hash-Named (Join-Path $env:APPDATA 'luong-hak')) + '|' + (Hash-Named $stateRoot) }
function Start-Link {
  $programs = (& "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -Command "[Environment]::GetFolderPath('Programs')").Trim()
  Get-ChildItem $programs -Recurse -Filter *.lnk -ErrorAction SilentlyContinue | Where-Object { $_.Name -match 'L.{1,3}ng HAK|Tinh Luong' } | Select-Object -First 1 -ExpandProperty FullName
}
function Link-Target([string]$lnk) { if ($lnk) { (New-Object -ComObject WScript.Shell).CreateShortcut($lnk).TargetPath } }
function Link-Mentions([string]$lnk,[string]$exe) {
  if (-not $lnk -or -not $exe) { return $false }
  $b = [IO.File]::ReadAllBytes($lnk)
  $u = [Text.Encoding]::Unicode.GetString($b); $a = [Text.Encoding]::GetEncoding(1252).GetString($b)
  return ($u.Contains($exe) -or $a.Contains($exe))
}
try {
  Seed-Data
  $id = [Security.Principal.WindowsIdentity]::GetCurrent().Name
  # Precondition: create a real directory symlink with the CURRENT (Standard User) rights. No junction fallback.
  [void][IO.Directory]::CreateDirectory($linkRoot); [void][IO.Directory]::CreateDirectory($target)
  [IO.File]::WriteAllText($sentinel, 'user file')
  try {
    [void](New-Item -ItemType SymbolicLink -Path $linkPath -Target $target)
    $it = Get-Item $linkPath -Force
    Ok 'SYM-precondition-symlink-created' ($it.LinkType -eq 'SymbolicLink' -and ($it.Attributes -band [IO.FileAttributes]::ReparsePoint)) "user=$id linkType=$($it.LinkType) target=$($it.Target)"
  } catch {
    Record 'SYM-precondition-symlink-created' 'BLOCKED_ENV' "user=$id error=[$($_.Exception.Message)] missing=SeCreateSymbolicLinkPrivilege (or Developer Mode) for this user; no junction used"
    exit 2
  }
  # 0. Baseline: official 2.1.44 installed with the normal Desktop (works), then Desktop becomes the symlink.
  $code = Run-Setup $Official 'official-baseline'
  Ok 'SYM-baseline-official-installed' ($code -eq 0) "exit=$code"
  $before = Snap
  $targetBefore = Hash-Dir $target
  $startBefore = Start-Link; $startBeforeTarget = Link-Target $startBefore
  Use-Desktop $linkPath
  $d = (& "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -Command "[Environment]::GetFolderPath('DesktopDirectory')").Trim()
  Ok 'SYM-desktop-redirected-to-symlink' ($d -eq $linkPath) "Desktop=$d"
  # 1. In-place upgrade with the candidate.
  $code = Run-Setup $Candidate 'cand-upgrade'
  Ok 'SYM-upgrade-exit0' ($code -eq 0) "exit=$code"
  Ok 'SYM-upgrade-skip-logged' ((Get-Content (Join-Path $Evidence 'cand-upgrade-setup-shortcut-log.txt') -Raw -ErrorAction SilentlyContinue) -match 'Skipped optional Desktop shortcut') 'skip reason logged'
  $exe = Get-ChildItem $installDir -Filter *.exe -ErrorAction SilentlyContinue | Where-Object Name -notmatch 'nstall' | Select-Object -First 1
  $sm = Start-Link; $smTarget = Link-Target $sm
  Ok 'SYM-startmenu-points-to-installed-exe' ([bool]($sm -and $exe -and (($smTarget -eq $exe.FullName) -or (Link-Mentions $sm $exe.FullName)))) "startMenu=$sm comTarget=[$smTarget] bytesContainExe=$(Link-Mentions $sm $exe.FullName) exe=$($exe.FullName)"
  Ok 'SYM-upgrade-target-dir-unchanged' ((Hash-Dir $target) -eq $targetBefore) 'symlink target tree (name+SHA-256) unchanged; no shortcut created through the link'
  Ok 'SYM-upgrade-symlink-intact' ((Get-Item $linkPath -Force).LinkType -eq 'SymbolicLink') 'symlink still a symlink'
  Ok 'SYM-upgrade-data-intact' ((Snap) -eq $before) 'sample data tree unchanged'
  # 2. Uninstall with the Desktop still a symlink.
  $un = Get-ChildItem $installDir -Filter 'Uninstall*.exe' | Select-Object -First 1
  $p = Start-Process $un.FullName -ArgumentList '/S' -PassThru -Wait
  Copy-Item (Join-Path $stateRoot 'setup-shortcut-skip-nsis.txt') (Join-Path $Evidence 'cand-uninstall-setup-shortcut-skip-nsis.txt') -ErrorAction SilentlyContinue
  Ok 'SYM-uninstall-exit0' ($p.ExitCode -eq 0) "exit=$($p.ExitCode)"
  Ok 'SYM-uninstall-target-dir-unchanged' ((Hash-Dir $target) -eq $targetBefore -and (Get-Content $sentinel -Raw) -eq 'user file') 'target tree and user sentinel unchanged after uninstall'
  Ok 'SYM-uninstall-symlink-intact' ((Get-Item $linkPath -Force).LinkType -eq 'SymbolicLink') 'symlink not followed/deleted'
  Ok 'SYM-uninstall-data-intact' ((Snap) -eq $before) 'sample data tree unchanged'
  Ok 'SYM-uninstall-startmenu-removed' (-not (Start-Link)) 'Start Menu shortcut removed by uninstaller'
} finally {
  Use-Desktop $origDesktop
  $results | ConvertTo-Json | Set-Content (Join-Path $Evidence 'p0-symlink-results.json')
}
if ($results | Where-Object result -eq 'FAIL') { throw 'P0 desktop-symlink scenario has failures' }
