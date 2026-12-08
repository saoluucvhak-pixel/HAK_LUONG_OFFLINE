# Hậu kiểm EXE CÔNG KHAI 2.1.44 bằng harness production (chuỗi 2.1.38 -> 2.1.41 -> 2.1.44) trên VM Windows QA cách ly.
# Kênh cấp phép: CỤC BỘ trong phiên QA (tệp trên VM). KHÔNG đăng GitHub, KHÔNG in mã vào log.
# Chế độ: -Preflight (không cần giấy phép) hoặc -Full (cần hồ sơ QA đã kích hoạt hợp lệ; người vận hành đặt phản hồi vào -ResponseFile).
param(
  [Parameter(Mandatory)][string]$Official,      # TinhLuongHAK-V10.4-Setup-2.1.44.exe (EXE công khai)
  [Parameter(Mandatory)][string]$Stable,        # TinhLuongHAK-V10.4-Setup-2.1.38.exe
  [Parameter(Mandatory)][string]$Prev41,        # TinhLuongHAK-V10.4-Setup-2.1.41.exe
  [Parameter(Mandatory)][string]$Harness,       # thư mục checkout nhánh claude/lucid-johnson-cbg4sg @ 302d78cf00a5351262e8f7b4ec18bbc8b510435b
  [Parameter(Mandatory)][string]$Out,
  [string]$ResponseFile = 'C:\hak-qa\response.json',
  [switch]$Full
)
$ErrorActionPreference = 'Stop'
if ($env:OS -ne 'Windows_NT' -or $env:HAK_QA_ISOLATED_VM -ne '1' -or -not (Test-Path 'C:\HAK_QA_ISOLATED_VM.marker')) { throw 'Chỉ chạy trên VM QA cách ly có dấu C:\HAK_QA_ISOLATED_VM.marker và HAK_QA_ISOLATED_VM=1' }
$pins = @{ $Official = '46419cd4e1bee18b5aa061f8abd4b5e0fbe5048c4e3d87c375e30e4039c98b8d'; $Stable = '7a7617410d51d164e43ab1ca4f9f5890c986df0035f757ecdf21b7d6abd4404c'; $Prev41 = 'da72d0f6279ccc282ac4877de08ea3d83b949feda62ec341a7dcc7e240a11918' }
foreach ($f in $pins.Keys) { $h = (Get-FileHash $f -Algorithm SHA256).Hash.ToLowerInvariant(); if ($h -ne $pins[$f]) { throw "SHA-256 không khớp: $f ($h)" } }
Push-Location $Harness
try {
  $head = (git rev-parse HEAD).Trim()
  if ($head -ne '302d78cf00a5351262e8f7b4ec18bbc8b510435b') { throw "Harness phải ở commit 302d78cf…, hiện $head" }
  git apply --check "$PSScriptRoot\production-upgrade-local-channel.patch"
  git apply "$PSScriptRoot\production-upgrade-local-channel.patch"
  Push-Location LuongHAK_Offline
  npm ci --no-audit --no-fund
  npm install --no-save --package-lock=false playwright@1.64.1 --no-audit --no-fund
  $env:HAK_REQUEST_CHANNEL = 'local'
  $env:HAK_LOCAL_RESPONSE_FILE = $ResponseFile
  $env:HAK_OWNER_GATE = $(if ($Full) { '1' } else { '0' })
  $env:HAK_SEAL_AUTHORS = 'local-qa'   # bắt buộc bởi harness; kênh cục bộ không dùng GitHub
  $env:HAK_WAIT_MINUTES = '90'
  node tests/e2e/production-upgrade.cjs --stable $Stable --prev41 $Prev41 --candidate $Official --route chain --out $Out
  $code = $LASTEXITCODE
  Pop-Location
} finally { Pop-Location }
# Tóm tắt đã lọc để báo lên GitHub: chỉ PASS/FAIL, SHA, không mã yêu cầu/phản hồi.
$r = Get-Content (Join-Path $Out 'results.json') -Raw | ConvertFrom-Json
[ordered]@{ mode = $(if ($Full) { 'full' } else { 'preflight' }); officialSha256 = $pins[$Official]; exitCode = $code
  total = @($r).Count; pass = @($r | Where-Object { $_.pass }).Count; fail = @($r | Where-Object { -not $_.pass }).Count } |
  ConvertTo-Json | Set-Content (Join-Path $Out 'filtered-summary.json')
exit $code
