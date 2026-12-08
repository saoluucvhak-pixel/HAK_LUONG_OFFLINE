# TC-68 (qua app) và TC-47/LU-D07 trên EXE CÔNG KHAI 2.1.44 với HỒ SƠ ĐÃ KÍCH HOẠT của công ty thử (VM QA cách ly).
# Không cấp phép trong script. Không in mã. Cài EXE công khai (kiểm SHA-256), chạy script, thu kết quả đã lọc.
param([Parameter(Mandatory)][string]$Official, [Parameter(Mandatory)][string]$Repo, [Parameter(Mandatory)][string]$ProfileData, [Parameter(Mandatory)][string]$ProfileLic,
  [Parameter(Mandatory)][string]$Out, [string]$User = 'admin', [Parameter(Mandatory)][string]$Password, [ValidateSet('tc68', 'tc47', 'both')][string]$Which = 'both',
  [string]$ResetResponseFile = 'C:\hak-qa\reset-response.json')
$ErrorActionPreference = 'Stop'
if ($env:OS -ne 'Windows_NT' -or $env:HAK_QA_ISOLATED_VM -ne '1' -or -not (Test-Path 'C:\HAK_QA_ISOLATED_VM.marker')) { throw 'Chỉ chạy trên VM QA cách ly có dấu C:\HAK_QA_ISOLATED_VM.marker' }
$OfficialPinnedSha = '46419cd4e1bee18b5aa061f8abd4b5e0fbe5048c4e3d87c375e30e4039c98b8d'
$h = (Get-FileHash $Official -Algorithm SHA256).Hash.ToLowerInvariant(); if ($h -ne $OfficialPinnedSha) { throw "SHA-256 EXE công khai không khớp: $h" }
[void][IO.Directory]::CreateDirectory($Out)
$inst = Join-Path $env:LOCALAPPDATA 'Programs\hak-official-qa'
Start-Process $Official -ArgumentList '/S', "/D=$inst" -Wait
$exe = Get-ChildItem $inst -Filter '*.exe' | Where-Object Name -notmatch 'nstall' | Select-Object -First 1; if (-not $exe) { throw 'Không thấy EXE đã cài' }
Push-Location (Join-Path $Repo 'LuongHAK_Offline')
try {
  npm ci --no-audit --no-fund; npm install --no-save --package-lock=false playwright@1.64.1 --no-audit --no-fund
  $env:HAK_PACKAGED_EXE = $exe.FullName; $env:HAK_PROFILE_DATA = $ProfileData; $env:HAK_PROFILE_LIC = $ProfileLic
  $env:TC68_USER = $User; $env:TC68_PASS = $Password; $env:TC47_USER = $User; $env:TC47_PASS = $Password
  $code = 0
  if ($Which -in 'tc68', 'both') { node tests/e2e/tc68-ui.cjs 2>&1 | Tee-Object -FilePath (Join-Path $Out 'tc68-ui.txt'); if ($LASTEXITCODE -ne 0) { $code = 1 } }
  if ($Which -in 'tc47', 'both') {
    $env:HAK_RESET_RESPONSE_FILE = $ResetResponseFile; $env:HAK_RESET_REQUEST_OUT = Join-Path $Out 'reset-request.local.txt'; $env:TC47_RESULTS = Join-Path $Out 'tc47-profile-results.json'
    node tests/e2e/tc47-profile.cjs 2>&1 | Tee-Object -FilePath (Join-Path $Out 'tc47-profile.txt'); if ($LASTEXITCODE -ne 0) { $code = 1 }
  }
} finally { Pop-Location }
"officialSha256: $h" | Set-Content (Join-Path $Out 'exe-sha256.txt')
& "$PSScriptRoot\collect-results.ps1" -In $Out -Out (Join-Path $Out 'to-github') -Label 'official-2144'
exit $code
