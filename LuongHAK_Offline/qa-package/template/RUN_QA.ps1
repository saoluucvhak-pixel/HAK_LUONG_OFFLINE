# HAK Luong Offline - Nghiem thu Windows QA (EXE CONG KHAI 2.1.44). Chay tren MAY AO rieng; khong dung may/du lieu luong thuc.
# Khong can cai Node/Git/GitHub token: dung chinh EXE chinh thuc (che do Node cua Electron) + Playwright dong goi san.
# Khong tat Defender/SmartScreen/UAC. Khong gui gi len GitHub. Ma yeu cau/phan hoi chi di qua chat rieng.
param(
  [ValidateSet('Auto', 'Verify', 'Smoke', 'Preflight106', 'Activate', 'TC68', 'TC47', 'GroupC', 'Collect', 'Cleanup')][string]$Phase = 'Auto',
  [string]$Work = 'C:\hak-qa',
  [string]$ResponseFile = 'C:\hak-qa\response.json',
  [string]$ResetResponseFile = 'C:\hak-qa\reset-response.json',
  [string]$AdminUser = 'admin', [string]$AdminPassword = '',
  [int]$Tc47MaxWaitMin = 90
)
$ErrorActionPreference = 'Stop'
$Root = $PSScriptRoot
$OFFICIAL_SHA = '46419cd4e1bee18b5aa061f8abd4b5e0fbe5048c4e3d87c375e30e4039c98b8d'
$Inst = Join-Path $Root 'installers'
$Official = Join-Path $Inst 'TinhLuongHAK-V10.4-Setup-2.1.44.exe'
$Out = Join-Path $Work 'out'; $Ev = Join-Path $Root 'evidence'
$NodeDir = Join-Path $Work 'nodehost'; $Node = Join-Path $NodeDir 'hak-node.exe'
$Profile = Join-Path $Work 'profile'
$AppExe = Join-Path $NodeDir 'Tinh Luong HAK.exe'   # EXE cong khai da cai (nguon: Setup 2.1.44 da kiem SHA-256)
[void][IO.Directory]::CreateDirectory($Work); [void][IO.Directory]::CreateDirectory($Out); [void][IO.Directory]::CreateDirectory($Ev)
function Log([string]$m) { $l = "[{0}] {1}" -f (Get-Date -Format 's'), $m; Write-Host $l; Add-Content (Join-Path $Out 'run-qa.log') $l -Encoding UTF8 }

# ---- 1. Cach ly: KHONG chay tren may co du lieu/ung dung HAK dang dung ----
function Assert-Isolated {
  $dry = ($env:HAK_QA_DRYRUN -eq '1' -and $env:GITHUB_ACTIONS -eq 'true')   # chi dung de chay thu tren GitHub runner
  $existing = @((Join-Path $env:APPDATA 'luong-hak'), (Join-Path $env:APPDATA 'Tinh Luong HAK'), (Join-Path $env:LOCALAPPDATA 'HAK'), (Join-Path $env:LOCALAPPDATA 'Programs\Tinh Luong HAK')) | Where-Object { Test-Path $_ }
  $reg = Get-ChildItem 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall' -ErrorAction SilentlyContinue | Where-Object { ($_.GetValue('DisplayName') -as [string]) -match 'Tinh Luong HAK|Tính Lương HAK' }
  if ($existing -or $reg) {
    if (Test-Path (Join-Path $Work 'qa-owned.marker')) { Log 'Phat hien cai dat HAK do chinh goi QA tao truoc do (qa-owned.marker) - tiep tuc.'; return }
    throw ("DUNG: may nay da co du lieu/ung dung HAK (" + (($existing + @($reg | ForEach-Object { $_.PSChildName })) -join '; ') + "). Day co the la may luong DANG DUNG. Chi chay tren may ao Windows rieng, khoi phuc ve snapshot sach.")
  }
  if (-not (Test-Path 'C:\HAK_QA_ISOLATED_VM.marker')) {
    if (-not $dry) {
      Write-Host 'Day co PHAI la MAY AO Windows rieng cho QA, khong chua du lieu luong that? Go dung cum:  TOI XAC NHAN LA MAY AO QA'
      if ((Read-Host) -cne 'TOI XAC NHAN LA MAY AO QA') { throw 'Khong xac nhan - dung.' }
    }
    Set-Content 'C:\HAK_QA_ISOLATED_VM.marker' ("xac nhan " + (Get-Date -Format s)) -Encoding ASCII
  }
  $env:HAK_QA_ISOLATED_VM = '1'
}

# ---- 2. Node host = chinh EXE cong khai da cai, doi ten de khong bi taskkill nham ----
function Ensure-NodeHost {
  if (Test-Path $Node) { return }
  Log 'Cai tam EXE cong khai de lay moi truong Node cua Electron, sao chep roi go cai dat de khong de lai dang ky/ung dung...'
  $tmpInst = Join-Path $Work 'nodehost-install'
  $p = Start-Process $Official -ArgumentList '/S', "/D=$tmpInst" -Wait -PassThru
  if ($p.ExitCode -ne 0) { throw "Cai node-host that bai, exit $($p.ExitCode)" }
  $src = Get-ChildItem $tmpInst -Filter '*.exe' | Where-Object { $_.Name -notmatch '^(uninstall|Uninstall)' } | Select-Object -First 1
  if (-not $src) { throw 'Khong thay EXE ung dung sau khi cai node-host' }
  [void][IO.Directory]::CreateDirectory($NodeDir)
  Copy-Item (Join-Path $tmpInst '*') $NodeDir -Recurse -Force
  Copy-Item (Join-Path $NodeDir $src.Name) $Node -Force
  Get-ChildItem $NodeDir -Filter '*.exe' | Where-Object { $_.Name -match '^(uninstall|Uninstall)' } | Remove-Item -Force
  $un = Get-ChildItem $tmpInst -Filter '*.exe' | Where-Object { $_.Name -match '^(uninstall|Uninstall)' } | Select-Object -First 1
  if ($un) { Start-Process $un.FullName -ArgumentList '/S', "_?=$tmpInst" -Wait; Remove-Item $tmpInst -Recurse -Force -ErrorAction SilentlyContinue }
  Set-Content (Join-Path $Work 'qa-owned.marker') 'goi QA tao' -Encoding ASCII
}
function Invoke-HakNode([string[]]$NodeArgs, [hashtable]$Env = @{}, [string]$Log = '') {
  $ErrorActionPreference = 'Continue'   # stderr cua node khong duoc lam dung script (PowerShell 5.1)
  $save = @{}; foreach ($k in (@($Env.Keys) + @('ELECTRON_RUN_AS_NODE', 'PLAYWRIGHT_MODULE', 'HAK_NODE_EXE'))) { $save[$k] = [Environment]::GetEnvironmentVariable($k, 'Process') }
  try {
    [Environment]::SetEnvironmentVariable('ELECTRON_RUN_AS_NODE', '1', 'Process')
    [Environment]::SetEnvironmentVariable('PLAYWRIGHT_MODULE', (Join-Path $Root 'vendor\playwright-core'), 'Process')
    [Environment]::SetEnvironmentVariable('HAK_NODE_EXE', $Node, 'Process')
    foreach ($k in $Env.Keys) { [Environment]::SetEnvironmentVariable($k, [string]$Env[$k], 'Process') }
    $wrap = Join-Path $Root 'tools\run.cjs'
    Write-Host ("INFO node={0} ELECTRON_RUN_AS_NODE={1} cwd={2}" -f $Node, $env:ELECTRON_RUN_AS_NODE, (Get-Location).Path)
    & $Node $wrap @NodeArgs 2>&1 | ForEach-Object { "$_" } | Tee-Object -FilePath $Log | ForEach-Object { if ($_ -match '^(PASS|FAIL|NOT_RUN|TC68|TC47|SMOKE|ALL PASS|STAGE)') { Write-Host $_ } }
    $script:NodeCode = $LASTEXITCODE
  } finally { foreach ($k in $save.Keys) { [Environment]::SetEnvironmentVariable($k, $save[$k], 'Process') } }
}
function Run-Node([string]$Label, [string[]]$NodeArgs, [hashtable]$Env = @{}) {
  $log = Join-Path $Out "$Label.log"
  Log "Chay $Label ..."
  $script:NodeCode = 0
  Invoke-HakNode $NodeArgs $Env $log
  $code = $script:NodeCode
  Log "$Label exit=$code"
  if ($code -ne 0) { Write-Host "--- 60 dong cuoi cua $log (da loc mau nhay cam) ---"; Get-Content $log -Tail 60 -Encoding UTF8 | ForEach-Object { [regex]::Replace($_, '(HAK4|HAKA4)\.[A-Za-z0-9_\-\.=]{20,}|HAKSEAL1[A-Za-z0-9_\-\.=:]*', '[REDACTED]') } | Out-Host }
  return [int]$code
}

# ---- Cac pha ----
function Phase-Verify {
  & (Join-Path $Root 'VERIFY_INSTALLER.ps1') *>&1 | Tee-Object -FilePath (Join-Path $Out 'verify.log')
  if ($LASTEXITCODE -ne 0) { throw 'VERIFY that bai - khong chay tiep.' }
}
function Phase-Smoke {
  Assert-Isolated; Ensure-NodeHost
  $c = Run-Node 'smoke-install-start-uninstall' @((Join-Path $Root 'tools\smoke.cjs'), $Official, $Out)
  if ($c -ne 0) { throw 'Smoke that bai' }
}
function Phase-Preflight106 {
  Assert-Isolated; Ensure-NodeHost
  $h = Join-Path $Root 'harness\LuongHAK_Offline'
  $env106 = @{ HAK_REQUEST_CHANNEL = 'local'; HAK_LOCAL_RESPONSE_FILE = $ResponseFile; HAK_OWNER_GATE = '0'; HAK_SEAL_AUTHORS = 'local-qa'; HAK_WAIT_MINUTES = '90' }
  Push-Location $h
  try { $c = Run-Node 'group-AB-preflight-chain' @('tests/e2e/production-upgrade.cjs', '--stable', (Join-Path $Inst 'TinhLuongHAK-V10.4-Setup-2.1.38.exe'), '--prev41', (Join-Path $Inst 'TinhLuongHAK-V10.4-Setup-2.1.41.exe'), '--candidate', $Official, '--route', 'chain', '--out', (Join-Path $Out 'group-AB')) $env106 } finally { Pop-Location }
  if ($c -ne 0) { throw 'Nhom A/B (preflight) co FAIL' }
}
function Phase-Activate {
  Assert-Isolated; Ensure-NodeHost
  if ($AdminPassword -eq '') { throw 'Dat -AdminPassword <mat khau admin cong ty thu> (mat khau gia lap, khong dung mat khau that).' }
  [void][IO.Directory]::CreateDirectory("$Profile\data"); [void][IO.Directory]::CreateDirectory("$Profile\lic")
  Write-Host ''
  Write-Host '=== VIEC CUA CHU SO HUU (mot lan, chi qua chat rieng) ==='
  Write-Host "1) Ma yeu cau HAK4 se duoc ghi vao: $Out\profile-request.local.txt  (KHONG dang GitHub)."
  Write-Host '2) Cap HAKA4 + tep .haksetup cho cong ty thu (xem README muc 4) roi dat JSON {"response":"...","file":"..."} vao:'
  Write-Host "   $ResponseFile"
  Write-Host '   Script se tu nhap vao app va kich hoat (toi da 90 phut).'
  $c = Run-Node 'activate-profile' @((Join-Path $Root 'tools\activate-profile.cjs')) @{ QA_EXE = $AppExe; HAK_PROFILE_DATA = "$Profile\data"; HAK_PROFILE_LIC = "$Profile\lic"; TC_USER = $AdminUser; TC_PASS = $AdminPassword; HAK_LOCAL_RESPONSE_FILE = $ResponseFile; HAK_REQUEST_OUT = (Join-Path $Out 'profile-request.local.txt'); HAK_WAIT_MINUTES = '90' }
  if ($c -ne 0) { throw 'Kich hoat ho so that bai hoac het thoi gian cho phan hoi' }
  Log 'Ho so da kich hoat. Nen chup snapshot hak-qa-activated-2144 (README muc 3).'
}
function Phase-Tc68 {
  Assert-Isolated; Ensure-NodeHost
  if (-not (Test-Path "$Profile\data")) { throw 'Chua co ho so da kich hoat (chay -Phase Activate truoc).' }
  $c = Run-Node 'tc68-ui-official' @((Join-Path $Root 'tests\tc68-ui.cjs')) @{ QA_EXE = $AppExe; HAK_PROFILE_DATA = "$Profile\data"; HAK_PROFILE_LIC = "$Profile\lic"; TC68_USER = $AdminUser; TC68_PASS = $AdminPassword }
  if ($c -ne 0) { throw 'TC-68 UI co FAIL' }
}
function Phase-Tc47 {
  Assert-Isolated; Ensure-NodeHost
  if (-not (Test-Path "$Profile\data")) { throw 'Chua co ho so da kich hoat.' }
  $c = Run-Node 'tc47-lud07-official' @((Join-Path $Root 'tests\tc47-profile.cjs')) @{ QA_EXE = $AppExe; HAK_PROFILE_DATA = "$Profile\data"; HAK_PROFILE_LIC = "$Profile\lic"; TC47_USER = $AdminUser; TC47_PASS = $AdminPassword; TC47_MAX_WAIT_MIN = $Tc47MaxWaitMin; HAK_RESET_RESPONSE_FILE = $ResetResponseFile; HAK_RESET_REQUEST_OUT = (Join-Path $Out 'reset-request.local.txt'); TC47_RESULTS = (Join-Path $Out 'tc47-results.json') }
  if ($c -ne 0) { throw 'TC-47/LU-D07 co FAIL' }
}
function Phase-GroupC {
  Assert-Isolated; Ensure-NodeHost
  $h = Join-Path $Root 'harness\LuongHAK_Offline'
  $env106 = @{ HAK_REQUEST_CHANNEL = 'local'; HAK_LOCAL_RESPONSE_FILE = $ResponseFile; HAK_OWNER_GATE = '1'; HAK_SEAL_AUTHORS = 'local-qa'; HAK_WAIT_MINUTES = '90' }
  Push-Location $h
  try { $c = Run-Node 'group-C-full-chain' @('tests/e2e/production-upgrade.cjs', '--stable', (Join-Path $Inst 'TinhLuongHAK-V10.4-Setup-2.1.38.exe'), '--prev41', (Join-Path $Inst 'TinhLuongHAK-V10.4-Setup-2.1.41.exe'), '--candidate', $Official, '--route', 'chain', '--out', (Join-Path $Out 'group-C')) $env106 } finally { Pop-Location }
  if ($c -ne 0) { throw 'Nhom C co FAIL' }
}
function Phase-Collect { & (Join-Path $Root 'COLLECT_EVIDENCE.ps1') -In $Out -Out $Ev }
function Phase-Cleanup {
  Remove-Item $NodeDir -Recurse -Force -ErrorAction SilentlyContinue
  Remove-Item (Join-Path $Work 'qa-owned.marker') -Force -ErrorAction SilentlyContinue
}

$global:ExitCode = 0
try {
  switch ($Phase) {
    'Verify' { Phase-Verify }
    'Smoke' { Phase-Verify; Phase-Smoke }
    'Preflight106' { Phase-Verify; Phase-Preflight106 }
    'Activate' { Phase-Verify; Phase-Activate }
    'TC68' { Phase-Verify; Phase-Tc68 }
    'TC47' { Phase-Verify; Phase-Tc47 }
    'GroupC' { Phase-Verify; Phase-GroupC }
    'Collect' { Phase-Collect }
    'Cleanup' { Phase-Cleanup }
    'Auto' {
      Phase-Verify; Phase-Smoke; Phase-Preflight106
      if (Test-Path "$Profile\data") { Phase-Tc68 } else { Log 'Chua co ho so da kich hoat: TC-68/TC-47/nhom C CHUA chay (BLOCKED_ENV cho toi khi Activate). Xem README muc 4.' }
      Phase-Collect
    }
  }
} catch { Log ("LOI: " + $_.Exception.Message); $global:ExitCode = 1; try { Phase-Collect } catch { } }
exit $global:ExitCode
