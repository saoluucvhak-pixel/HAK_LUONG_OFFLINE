# Thử Setup (NSIS) CÓ GIAO DIỆN trên máy ảo Windows của GitHub Actions: điều khiển các nút của cửa sổ Setup thật bằng Win32.
#   pwsh tests/e2e/setup-gui.ps1 -Setup <Setup.exe> -OutDir <thư mục ảnh/nhật ký>
# Kiểm: trang "Cài mới / Cập nhật" hiện ra, mặc định đúng (thư mục trống = Cài mới, đã có app = Cập nhật), lựa chọn ghi đúng vào dấu install-pending,
# Setup mở cửa sổ kích hoạt của app (--hak-enroll-install), hủy kích hoạt thì Setup báo chưa kích hoạt. Chụp ảnh từng bước.
param([Parameter(Mandatory)][string]$Setup, [Parameter(Mandatory)][string]$OutDir, [switch]$FunctionsOnly)
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force $OutDir | Out-Null
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type @'
using System; using System.Text; using System.Collections.Generic; using System.Runtime.InteropServices;
public class W {
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc p, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumChildWindows(IntPtr h, EnumProc p, IntPtr l);
  [DllImport("user32.dll", CharSet=CharSet.Unicode, EntryPoint="SendMessageTimeoutW")] static extern IntPtr SendMessageTimeoutText(IntPtr h, uint m, IntPtr w, StringBuilder l, uint f, uint t, out IntPtr r);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsWindowEnabled(IntPtr h);
  [DllImport("user32.dll")] public static extern int GetDlgCtrlID(IntPtr h);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr SendMessageTimeout(IntPtr h, uint m, IntPtr w, IntPtr l, uint f, uint t, out IntPtr r);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  [DllImport("user32.dll", EntryPoint="GetWindowRect")] public static extern bool GetRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint dx, uint dy, uint d, UIntPtr e);
  public static void MouseClick(IntPtr h) { RECT r; GetRect(h, out r); SetCursorPos((r.L + r.R) / 2, (r.T + r.B) / 2); mouse_event(2, 0, 0, 0, UIntPtr.Zero); mouse_event(4, 0, 0, 0, UIntPtr.Zero); }
  public static void CommandOk(IntPtr top, IntPtr btn) { PostMessage(top, 0x111, (IntPtr)1, btn); }
  public static List<IntPtr> Top() { var r = new List<IntPtr>(); EnumWindows((h, l) => { r.Add(h); return true; }, IntPtr.Zero); return r; }
  public static List<IntPtr> Kids(IntPtr p) { var r = new List<IntPtr>(); EnumChildWindows(p, (h, l) => { r.Add(h); return true; }, IntPtr.Zero); return r; }
  // Không dùng GetWindowText: khi Setup đang bận chép file (hoặc chờ app kích hoạt) nó chặn vô hạn. WM_GETTEXT có hạn chờ thì bỏ qua cửa sổ treo.
  public static string Text(IntPtr h) { var s = new StringBuilder(512); IntPtr r; var ok = SendMessageTimeoutText(h, 0xD, (IntPtr)512, s, 2, 300, out r); return ok == IntPtr.Zero ? "" : s.ToString(); }
  public static string Cls(IntPtr h) { var s = new StringBuilder(256); GetClassName(h, s, 256); return s.ToString(); }
  public static uint Pid(IntPtr h) { uint p; GetWindowThreadProcessId(h, out p); return p; }
  public static long Send(IntPtr h, uint m) { IntPtr r; var ok = SendMessageTimeout(h, m, IntPtr.Zero, IntPtr.Zero, 2, 5000, out r); return ok == IntPtr.Zero ? -1 : r.ToInt64(); }
}
'@
$BM_CLICK = 0xF5; $BM_GETCHECK = 0xF0
function Shot($name) {
  $b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
  $bmp = New-Object System.Drawing.Bitmap $b.Width, $b.Height
  $g = [System.Drawing.Graphics]::FromImage($bmp); $g.CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size)
  $bmp.Save((Join-Path $OutDir "$name.png")); $g.Dispose(); $bmp.Dispose()
}
function Controls([int]$setupPid) {   # mọi điều khiển của các cửa sổ hiện của tiến trình Setup
  $out = @()
  foreach ($t in [W]::Top()) {
    if ([W]::Pid($t) -ne $setupPid -or -not [W]::IsWindowVisible($t)) { continue }
    $out += [pscustomobject]@{ H = $t; Top = $t; Cls = [W]::Cls($t); Text = [W]::Text($t); Id = [W]::GetDlgCtrlID($t); On = [W]::IsWindowEnabled($t) }
    foreach ($k in [W]::Kids($t)) { $out += [pscustomobject]@{ H = $k; Top = $t; Cls = [W]::Cls($k); Text = [W]::Text($k); Id = [W]::GetDlgCtrlID($k); On = [W]::IsWindowEnabled($k) } }
  }
  $out
}
$script:lastDump = ''
function Dump($setupPid, $name) {   # ghi ra tệp và in ra nhật ký mỗi khi các điều khiển trên màn hình thay đổi
  $t = Controls $setupPid | Select-Object Cls, Id, On, Text | Format-Table -AutoSize | Out-String -Width 300
  if ($t -ne $script:lastDump) { $script:lastDump = $t; Set-Content (Join-Path $OutDir "$name.txt") $t -Encoding utf8; Write-Host "--- $name"; Write-Host $t }
}
$script:clickSig = ''; $script:clickN = 0
function Click($c) {   # BM_CLICK; nếu màn hình không đổi sau vài lần thì thử WM_COMMAND, rồi chuột thật
  $sig = "$($c.Top)|$($c.Text)"
  if ($sig -eq $script:clickSig) { $script:clickN++ } else { $script:clickSig = $sig; $script:clickN = 0 }
  $m = [int][math]::Floor($script:clickN / 4) % 3
  switch ($m) {
    0 { [void][W]::Send($c.H, $BM_CLICK) }
    1 { Write-Host "(bấm bằng WM_COMMAND, lần $($script:clickN))"; [W]::CommandOk($c.Top, $c.H) }
    2 { Write-Host "(bấm bằng chuột thật, lần $($script:clickN))"; [W]::SetForegroundWindow($c.Top) | Out-Null; [W]::MouseClick($c.H) }
  }
}
function Marker { $f = Join-Path $env:LOCALAPPDATA 'HAK\LuongOffline\install-pending'; if (Test-Path $f) { (Get-Content $f -Raw).Trim() } else { $null } }
function Installed-AppProcesses([string]$installDirectory) {
  $prefix = $installDirectory.TrimEnd('\') + '\'
  Get-Process -ErrorAction SilentlyContinue | Where-Object {
    $_.Path -and $_.Path.StartsWith($prefix, [StringComparison]::OrdinalIgnoreCase)
  }
}
function Run-Setup($label, $dir, [string]$choose, [string]$expectDefault) {
  $marker = Join-Path $env:LOCALAPPDATA 'HAK\LuongOffline\install-pending'
  Remove-Item $marker -Force -ErrorAction SilentlyContinue
  Write-Host "=== $label ==="
  $p = Start-Process -FilePath $Setup -ArgumentList "/D=$dir" -PassThru
  $sawPage = $false; $seen = 0; $tick = 0; $deadline = (Get-Date).AddMinutes(3); $enrolled = $false; $sawNotActivated = $false; $step = 0; $markerValue = $null
  try {
    while (-not $p.HasExited -and (Get-Date) -lt $deadline) {
      Start-Sleep -Milliseconds 1500
      $p.Refresh(); $tick++
      if ($tick % 7 -eq 0) {
        $wins = foreach ($t in [W]::Top()) { if ([W]::IsWindowVisible($t)) { $tp = [W]::Pid($t); $tt = [W]::Text($t); if ($tt) { "$tp[$([W]::Cls($t))]'$tt'" } } }
        Write-Host "[nhịp $tick] Setup pid=$($p.Id) thoát=$($p.HasExited) dấu='$(Marker)' cửa sổ: $($wins -join ' | ')"
      }
      # Đang cài xong, Setup chờ cửa sổ kích hoạt của app: dấu đã có thì đọc, chụp ảnh rồi tắt app để Setup đi tiếp.
      $m = Marker
      if ($m -and -not $enrolled) {
        $markerValue = $m
        for ($i = 0; $i -lt 45 -and -not $enrolled; $i++) {
          Start-Sleep -Milliseconds 1000
          # Mọi tiến trình chạy từ thư mục cài, và các cửa sổ hiện của chúng (tên cửa sổ có thể nằm ở tiến trình con).
          $procs = @(Installed-AppProcesses $dir)
          $ids = $procs | ForEach-Object { [uint32]$_.Id }
          $wins = @(foreach ($t in [W]::Top()) { if ($ids -contains [W]::Pid($t) -and [W]::IsWindowVisible($t)) { [pscustomobject]@{ Pid = [W]::Pid($t); Cls = [W]::Cls($t); Title = [W]::Text($t) } } })
          if ($i % 5 -eq 0) { Write-Host "[chờ kích hoạt $i] tiến trình app: $(($procs | ForEach-Object { "$($_.Id)/$($_.ProcessName)" }) -join ', '); cửa sổ: $(($wins | ForEach-Object { "$($_.Pid)[$($_.Cls)]'$($_.Title)'" }) -join ' | ')" }
          $activationWindows = @($wins | Where-Object { $_.Title -match 'HAK' })
          if ($activationWindows.Count -gt 0) {
            Shot "$label-activation-window"
            $titles = ($activationWindows | ForEach-Object { $_.Title }) -join ' | '
            Write-Host "Cửa sổ kích hoạt của app: $titles"
            $enrolled = $true; $procs | Stop-Process -Force -ErrorAction SilentlyContinue
          }
        }
        if (-not $enrolled) { Shot "$label-no-activation-window"; throw "${label}: Setup không mở cửa sổ kích hoạt của app" }
        Start-Sleep -Seconds 2; continue
      }
      $cs = Controls $p.Id
      if (-not $cs) { Write-Host "(không thấy cửa sổ Setup nào; tiến trình còn chạy: $(-not $p.HasExited))"; continue }
      $step++; Dump $p.Id "$label-step$step"
      $radioNew = $cs | Where-Object { $_.Cls -eq 'Button' -and $_.Text -like 'Cài mới*' } | Select-Object -First 1
      $radioUpd = $cs | Where-Object { $_.Cls -eq 'Button' -and $_.Text -like 'Cập nhật*' } | Select-Object -First 1
      if ($radioNew -and $radioUpd -and -not $sawPage) {
        $sawPage = $true
        $newOn = [W]::Send($radioNew.H, $BM_GETCHECK) -eq 1; $updOn = [W]::Send($radioUpd.H, $BM_GETCHECK) -eq 1
        Write-Host "Trang chọn cách cài: Cài mới=$newOn, Cập nhật=$updOn (mong đợi mặc định: $expectDefault)"
        if ($expectDefault -eq 'new' -and -not ($newOn -and -not $updOn)) { Shot "$label-wrong-default"; throw "${label}: mặc định phải là Cài mới" }
        if ($expectDefault -eq 'update' -and -not ($updOn -and -not $newOn)) { Shot "$label-wrong-default"; throw "${label}: mặc định phải là Cập nhật" }
        Shot "$label-mode-page-default"
        if ($choose -eq 'new') { Click $radioNew } elseif ($choose -eq 'update') { Click $radioUpd }
        Start-Sleep -Milliseconds 500
        if ($choose) { Shot "$label-mode-page-chosen-$choose" }
      }
      # Hộp thoại "Chưa kích hoạt giấy phép HAK..." của Setup (nút OK có Id 2): đúng hành vi khi người cài hủy kích hoạt.
      $okBtn = $cs | Where-Object { $_.Cls -eq 'Button' -and $_.Text -eq 'OK' -and $_.On } | Select-Object -First 1
      if ($okBtn) {
        if ($cs | Where-Object { $_.Cls -eq 'Static' -and $_.Text -like 'Chưa kích hoạt giấy phép HAK*' }) { $sawNotActivated = $true; Write-Host "Setup báo: Chưa kích hoạt giấy phép HAK (đúng khi hủy kích hoạt)"; Shot "${label}-setup-not-activated-message" }
        Click $okBtn; continue
      }
      $next = $cs | Where-Object { $_.Cls -eq 'Button' -and $_.Id -eq 1 -and $_.On } | Select-Object -First 1
      if (-not $next) { continue }
      if ($next.Text -match 'Finish|Hoàn|Close|Đóng') {
        # Trang cuối: bỏ chọn "Chạy sau khi cài" rồi đóng.
        foreach ($c in ($cs | Where-Object { $_.Cls -eq 'Button' -and $_.Text -match 'Run|Chạy|Launch' })) { if ([W]::Send($c.H, $BM_GETCHECK) -eq 1) { Click $c } }
        Shot "$label-finish-page"
      }
      if ($next.Text -match '^&?Install|Cài đặt') { Shot "$label-before-install" }
      Click $next
    }
    if (-not $p.HasExited) { Shot "$label-timeout"; Get-Process | Where-Object { $_.MainWindowTitle } | ForEach-Object { Write-Host "tiến trình có cửa sổ: $($_.Id) $($_.ProcessName) '$($_.MainWindowTitle)'" }; Get-Process | Where-Object { $_.ProcessName -match 'Setup|Tinh' } | ForEach-Object { Write-Host "liên quan: $($_.Id) $($_.ProcessName)" }; throw "${label}: Setup không kết thúc trong 3 phút" }
    if (-not $sawPage) { throw "${label}: không thấy trang chọn Cài mới / Cập nhật" }
    if (-not $enrolled) { throw "${label}: không thấy bước kích hoạt khi cài" }
    if (-not $sawNotActivated) { throw "${label}: Setup không báo 'Chưa kích hoạt' sau khi hủy kích hoạt" }
    Write-Host "Dấu install-pending = '$markerValue'"
    $want = if ($choose) { $choose } else { $expectDefault }
    if ($markerValue -ne $want) { throw "${label}: dấu install-pending là '$markerValue', mong đợi '$want'" }
    Write-Host "ĐẠT: $label (Setup thoát mã $($p.ExitCode))"
  } finally {
    if (-not $p.HasExited) { $p.Kill($true); [void]$p.WaitForExit(5000) }
    foreach ($proc in (Installed-AppProcesses $dir)) {
      $proc | Stop-Process -Force -ErrorAction SilentlyContinue
      [void]$proc.WaitForExit(5000)
    }
  }
}
if ($FunctionsOnly) { return }
# Thư mục cài có đúng tên sản phẩm như mặc định thật (%LOCALAPPDATA%\Programs\Tinh Luong HAK); nếu không, electron-builder tự thêm tên sản phẩm sau trang chọn thư mục.
$root = Join-Path $env:RUNNER_TEMP 'hak-gui-install'
$dir = Join-Path $root 'Tinh Luong HAK'
Remove-Item $root -Recurse -Force -ErrorAction SilentlyContinue
try {
  Run-Setup 'A-cai-moi-mac-dinh' $dir '' 'new'
  Run-Setup 'B-da-co-app-mac-dinh-cap-nhat' $dir '' 'update'
  Run-Setup 'C-da-co-app-chon-cai-moi' $dir 'new' 'update'
} catch {
  Shot 'loi'; Write-Host "LỖI: $_"; throw
}
