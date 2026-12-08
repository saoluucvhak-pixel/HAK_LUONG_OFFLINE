# Preflight cho VM Windows QA cách ly. Không cần giấy phép. Ghi preflight.json (không chứa mã/giấy phép/dữ liệu lương).
param([string]$Out = 'C:\hak-qa\out', [string]$SnapshotName = '', [string[]]$ExePaths = @(), [string[]]$ExpectedSha256 = @(), [switch]$AllowExistingHakData)
$ErrorActionPreference = 'Stop'
[void][IO.Directory]::CreateDirectory($Out)
$checks = [Collections.Generic.List[object]]::new()
function Check([string]$id, [bool]$ok, [string]$detail) { $checks.Add([pscustomobject]@{ id = $id; result = $(if ($ok) { 'PASS' } else { 'FAIL' }); detail = $detail }); Write-Host ("{0} {1} - {2}" -f $(if ($ok) { 'PASS' } else { 'FAIL' }), $id, $detail) }
$marker = Test-Path 'C:\HAK_QA_ISOLATED_VM.marker'
Check 'vm-marker' ($marker -and $env:HAK_QA_ISOLATED_VM -eq '1') 'C:\HAK_QA_ISOLATED_VM.marker và HAK_QA_ISOLATED_VM=1 (xác nhận KHÔNG phải máy lương)'
Check 'os' ($env:OS -eq 'Windows_NT') ((Get-CimInstance Win32_OperatingSystem).Caption + ' ' + (Get-CimInstance Win32_OperatingSystem).Version)
$free = (Get-PSDrive C).Free / 1GB; Check 'disk-free-gb>=10' ($free -ge 10) ("{0:N1} GB" -f $free)
foreach ($tool in 'node', 'pwsh', 'git') { $c = Get-Command $tool -ErrorAction SilentlyContinue; Check "tool-$tool" ([bool]$c) $(if ($c) { (& $c.Source --version 2>&1 | Select-Object -First 1) } else { 'chưa cài (xem mục 2 của gói)' }) }
$nodeV = (& node --version 2>$null); Check 'node>=22' ([bool]($nodeV -match '^v(2[2-9]|[3-9]\d)')) "$nodeV"
$hak = @((Join-Path $env:APPDATA 'luong-hak'), (Join-Path $env:LOCALAPPDATA 'HAK'), (Join-Path $env:LOCALAPPDATA 'Programs\hak*')) | Where-Object { Test-Path $_ }
Check 'no-existing-hak-data' ($AllowExistingHakData -or -not $hak) $(if ($hak) { 'Đã có dữ liệu/ứng dụng HAK: ' + ($hak -join '; ') + ' — khôi phục snapshot sạch hoặc dùng -AllowExistingHakData cho snapshot đã kích hoạt' } else { 'sạch' })
Check 'snapshot-name-recorded' ($SnapshotName -ne '') "snapshot: '$SnapshotName' (ghi tên snapshot đã khôi phục trước khi chạy)"
for ($i = 0; $i -lt $ExePaths.Count; $i++) {
  $ok = $false; $d = 'không thấy tệp'
  if (Test-Path $ExePaths[$i]) { $h = (Get-FileHash $ExePaths[$i] -Algorithm SHA256).Hash.ToLowerInvariant(); $ok = ($ExpectedSha256.Count -gt $i -and $h -eq $ExpectedSha256[$i].ToLowerInvariant()); $d = "$(Split-Path $ExePaths[$i] -Leaf) sha256=$h" }
  Check "exe-sha256-$i" $ok $d
}
$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
Check 'who-am-i' $true ("{0}; quản trị={1}" -f [Security.Principal.WindowsIdentity]::GetCurrent().Name, $admin)
[ordered]@{ at = (Get-Date).ToString('s'); host = $env:COMPUTERNAME; checks = $checks } | ConvertTo-Json -Depth 4 | Set-Content (Join-Path $Out 'preflight.json')
if ($checks | Where-Object result -eq 'FAIL') { Write-Host 'PREFLIGHT FAIL'; exit 1 } else { Write-Host 'PREFLIGHT PASS' }
