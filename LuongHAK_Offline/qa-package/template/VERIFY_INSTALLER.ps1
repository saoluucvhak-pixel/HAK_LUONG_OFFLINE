# Kiem nguon goc goi QA va bo cai. Khong can quyen quan tri, khong in ma/giay phep.
# 1) Doi chieu MANIFEST.sha256.txt cho moi tep trong goi. 2) Tai (neu thieu) bo cai CHINH THUC tu GitHub Release va doi chieu SHA-256 ghim san.
param([string]$Root = $PSScriptRoot, [string]$Installers = (Join-Path $PSScriptRoot 'installers'), [switch]$NoDownload)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'   # PowerShell 5.1: thanh tien trinh lam tai rat cham
$fail = 0
function Say([string]$r, [string]$m) { Write-Host ("{0} {1}" -f $r, $m); if ($r -eq 'FAIL') { $script:fail++ } }
$man = Join-Path $Root 'MANIFEST.sha256.txt'
if (-not (Test-Path $man)) { Say 'FAIL' 'thieu MANIFEST.sha256.txt'; exit 1 }
$n = 0
foreach ($line in Get-Content $man -Encoding UTF8) {
  if ($line -notmatch '^([0-9a-f]{64})\s\s(.+)$') { continue }
  $want = $Matches[1]; $rel = $Matches[2]; $p = Join-Path $Root ($rel -replace '/', '\')
  if (-not (Test-Path $p)) { Say 'FAIL' "thieu tep $rel"; continue }
  $got = (Get-FileHash $p -Algorithm SHA256).Hash.ToLowerInvariant()
  if ($got -ne $want) { Say 'FAIL' "SHA-256 khong khop: $rel" } else { $n++ }
}
Say $(if ($fail) { 'FAIL' } else { 'PASS' }) "manifest goi QA: $n tep khop"
$pins = [ordered]@{
  'TinhLuongHAK-V10.4-Setup-2.1.44.exe' = '46419cd4e1bee18b5aa061f8abd4b5e0fbe5048c4e3d87c375e30e4039c98b8d'
  'TinhLuongHAK-V10.4-Setup-2.1.41.exe' = 'da72d0f6279ccc282ac4877de08ea3d83b949feda62ec341a7dcc7e240a11918'
  'TinhLuongHAK-V10.4-Setup-2.1.38.exe' = '7a7617410d51d164e43ab1ca4f9f5890c986df0035f757ecdf21b7d6abd4404c' }
[void][IO.Directory]::CreateDirectory($Installers)
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
foreach ($k in $pins.Keys) {
  $f = Join-Path $Installers $k
  if (-not (Test-Path $f) -and -not $NoDownload) {
    $ver = ($k -replace '^.*Setup-(.+)\.exe$', '$1')
    $url = "https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/releases/download/v$ver/$k"
    try { Invoke-WebRequest -Uri $url -OutFile $f -UseBasicParsing } catch { Say 'FAIL' "khong tai duoc $k tu Release chinh thuc"; continue }
  }
  if (-not (Test-Path $f)) { Say 'FAIL' "thieu $k (dat vao thu muc installers)"; continue }
  $h = (Get-FileHash $f -Algorithm SHA256).Hash.ToLowerInvariant()
  if ($h -eq $pins[$k]) { Say 'PASS' "$k SHA-256 $h" } else { Remove-Item $f -Force; Say 'FAIL' "$k SHA-256 sai ($h) - da xoa tep, KHONG chay tiep" }
  $sig = (Get-AuthenticodeSignature $f).Status
  Write-Host "INFO $k Authenticode: $sig (ban 2.1.44 chua ky so la dung thiet ke; SmartScreen co the canh bao - KHONG tat SmartScreen, chon 'Van chay' tren may ao)"
}
if ($fail) { Write-Host 'VERIFY FAIL'; exit 1 } else { Write-Host 'VERIFY PASS'; exit 0 }
