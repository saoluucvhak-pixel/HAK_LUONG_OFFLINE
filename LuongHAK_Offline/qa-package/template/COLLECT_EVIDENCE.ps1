# Thu ket qua DA LOC. Chi giu dong PASS/FAIL/NOT_RUN/SHA/ma thoat; xoa ma yeu cau/phan hoi/goi niem phong, GUID (installId), khoa rieng, duong dan nguoi dung.
# Dung (exit 3) neu sau loc con chuoi nhay cam. Ket qua: evidence\filtered\*.txt, EVIDENCE_SUMMARY.md, HAK_QA_EVIDENCE.zip (an toan de gui chu so huu/GitHub).
param([string]$In = 'C:\hak-qa\out', [string]$Out = (Join-Path $PSScriptRoot 'evidence'))
$ErrorActionPreference = 'Stop'
$sens = 'HAK4\.[A-Za-z0-9_\-\.=]{20,}', 'HAKA4\.[A-Za-z0-9_\-\.=]{20,}', 'HAKSEAL1[A-Za-z0-9_\-\.=:]*', '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}', '-----BEGIN [A-Z ]*PRIVATE KEY-----', '[A-Za-z]:\\Users\\[^\\\s]+'
$dest = Join-Path $Out 'filtered'
if (Test-Path $dest) { Remove-Item $dest -Recurse -Force }
[void][IO.Directory]::CreateDirectory($dest)
$man = New-Object System.Collections.Generic.List[object]; $bad = 0
if (Test-Path $In) {
  foreach ($f in Get-ChildItem $In -Recurse -File -Include *.txt, *.log, *.json | Where-Object { $_.Name -notmatch 'request|response|haksetup|seal|license|installId' }) {
    $keep = Get-Content $f.FullName -Encoding UTF8 | Where-Object { $_ -match '^\s*(PASS|FAIL|NOT_RUN|BLOCKED|TC68|TC47|SMOKE|ALL PASS|PREFLIGHT|VERIFY|STAGE)' -or $_ -match '"(id|name|result|status|pass|exitCode|total|fail|mode)"' -or $_ -match 'sha256|SHA-256|exit=|BLOCKED_ENV|LOI:' }
    $clean = $keep | ForEach-Object { $l = $_; foreach ($p in $sens) { $l = [regex]::Replace($l, $p, '[REDACTED]') }; $l }
    $name = ($f.FullName.Substring($In.Length).TrimStart('\', '/') -replace '[\\/:]', '_')
    Set-Content (Join-Path $dest $name) $clean -Encoding UTF8
  }
}
foreach ($f in Get-ChildItem $dest -File) {
  $t = Get-Content $f.FullName -Raw; if ($null -eq $t) { $t = '' }
  foreach ($p in $sens) { if ($t -match $p) { $bad++; Write-Host "Con chuoi nhay cam trong $($f.Name)" } }
  $man.Add([ordered]@{ file = $f.Name; sha256 = (Get-FileHash $f.FullName -Algorithm SHA256).Hash.ToLowerInvariant(); bytes = $f.Length })
}
$man | ConvertTo-Json | Set-Content (Join-Path $Out 'filtered-manifest.json')
$all = Get-ChildItem $dest -File | ForEach-Object { Get-Content $_.FullName -Encoding UTF8 }
$p = @($all | Where-Object { $_ -match '^\s*PASS ' }).Count; $fl = @($all | Where-Object { $_ -match '^\s*FAIL ' }).Count
$blk = @($all | Where-Object { $_ -match 'BLOCKED_ENV' }).Count; $err = @($all | Where-Object { $_ -match 'LOI:' }).Count
$sum = @("# Tom tat bang chung QA (da loc)", "", "- Thoi diem: $(Get-Date -Format s)", "- May: ao QA (ten may khong ghi)", "- PASS: $p  |  FAIL: $fl  |  dong BLOCKED_ENV: $blk  |  dong LOI: $err", "- SHA-256 EXE cong khai 2.1.44: 46419cd4e1bee18b5aa061f8abd4b5e0fbe5048c4e3d87c375e30e4039c98b8d", "- Cac tep da loc: $($man.Count) (xem filtered-manifest.json)", "", "Khong co ket qua nao duoc tinh PASS neu khong co dong PASS trong tep da loc.", "Neu co dong BLOCKED_ENV: TC-68 / TC-47 / LU-D07 / nhom C CHUA chay - day KHONG phai ket qua dat. Neu co dong LOI: lan chay da dung giua chung.")
Set-Content (Join-Path $Out 'EVIDENCE_SUMMARY.md') $sum -Encoding UTF8
if ($bad) { Write-Host 'Loc chua sach: KHONG gui di'; exit 3 }
$zip = Join-Path $Out 'HAK_QA_EVIDENCE.zip'; if (Test-Path $zip) { Remove-Item $zip -Force }
Compress-Archive -Path (Join-Path $Out 'filtered'), (Join-Path $Out 'EVIDENCE_SUMMARY.md'), (Join-Path $Out 'filtered-manifest.json') -DestinationPath $zip
Write-Host "Da loc $($man.Count) tep -> $zip"
exit 0
