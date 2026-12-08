# Thu kết quả ĐÃ LỌC để báo lên GitHub. Chỉ giữ dòng PASS/FAIL/NOT_RUN và SHA-256; loại mã yêu cầu/phản hồi/gói niêm phong, installId, đường dẫn dữ liệu.
# Dừng (exit 3) nếu sau lọc vẫn còn chuỗi nhạy cảm. Kết quả: <Out>\filtered\*.txt + filtered-manifest.json (SHA-256 từng tệp).
param([Parameter(Mandatory)][string]$In, [Parameter(Mandatory)][string]$Out, [string]$Label = 'run')
$ErrorActionPreference = 'Stop'
$sens = 'HAK4\.[A-Za-z0-9_\-\.=]{20,}', 'HAKA4\.[A-Za-z0-9_\-\.=]{20,}', 'HAKSEAL1[A-Za-z0-9_\-\.=:]*', '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}', '-----BEGIN [A-Z ]*PRIVATE KEY-----', '[A-Za-z]:\\Users\\[^\\\s"]+'
$dest = Join-Path $Out 'filtered'; if (Test-Path $dest) { Remove-Item $dest -Recurse -Force }; [void][IO.Directory]::CreateDirectory($dest)
$man = [Collections.Generic.List[object]]::new(); $bad = 0
foreach ($f in Get-ChildItem $In -Recurse -File -Include *.txt, *.log, *.json | Where-Object { $_.Name -notmatch 'request|response|haksetup|seal|license|installId' }) {
  $keep = Get-Content $f.FullName -Encoding UTF8 | Where-Object { $_ -match '^\s*(PASS|FAIL|NOT_RUN|BLOCKED|TC68|TC47|ALL PASS|PREFLIGHT)' -or $_ -match '"(id|result|status|exitCode|pass|fail|total|mode|officialSha256)"' -or $_ -match 'sha256' }
  $clean = $keep | ForEach-Object { $l = $_; foreach ($p in $sens) { $l = [regex]::Replace($l, $p, '[REDACTED]') }; $l }
  $name = "$Label-" + ($f.FullName.Substring($In.Length).TrimStart('\', '/') -replace '[\\/:]', '_')
  Set-Content (Join-Path $dest $name) $clean -Encoding UTF8
}
foreach ($f in Get-ChildItem $dest -File) { $t = Get-Content $f.FullName -Raw; foreach ($p in $sens) { if ($t -match $p) { $bad++; Write-Host "Còn chuỗi nhạy cảm trong $($f.Name)" } }
  $man.Add([ordered]@{ file = $f.Name; sha256 = (Get-FileHash $f.FullName -Algorithm SHA256).Hash.ToLowerInvariant(); bytes = $f.Length }) }
$man | ConvertTo-Json | Set-Content (Join-Path $Out 'filtered-manifest.json')
if ($bad) { Write-Host 'Lọc chưa sạch: KHÔNG đưa lên GitHub'; exit 3 }
Write-Host "Đã lọc $($man.Count) tệp vào $dest"
exit 0
