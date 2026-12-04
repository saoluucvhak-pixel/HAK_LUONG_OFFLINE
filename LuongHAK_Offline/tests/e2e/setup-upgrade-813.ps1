param(
  [Parameter(Mandatory)][string]$Candidate,
  [Parameter(Mandatory)][string]$Previous,
  [Parameter(Mandatory)][ValidatePattern('^\d+\.\d+\.\d+$')][string]$CandidateVersion,
  [switch]$VerifyLaunchBlocked,
  [switch]$Transactional,
  [Parameter(Mandatory)][ValidateSet('core', 'gui')][string]$Suite,
  [Parameter(Mandatory)][string]$OutDir
)
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted') {
  throw 'This installer probe requires an isolated GitHub-hosted runner'
}
$guard = Join-Path $env:LOCALAPPDATA 'HAK\LuongOffline\setup-running.lock'
$journal = Join-Path $env:LOCALAPPDATA 'HAK\LuongOffline\setup-transaction\journal.json'
$root = Join-Path $env:RUNNER_TEMP 'hak-windows-qa-813'
$installDir = Join-Path $root 'Tinh Luong HAK'
$profile = Join-Path $root 'synthetic-profile'
$database = Join-Path $profile 'data.sqlite'
$appExe = Join-Path $installDir 'Tinh Luong HAK.exe'
$asar = Join-Path $installDir 'resources\app.asar'
$results = [System.Collections.Generic.List[Object]]::new()
$candidateVersionPattern = "^$([regex]::Escape($CandidateVersion))(\.|$)"
$env:HAK_USER_DATA = $profile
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

function Hash([string]$file) {
  $stream = [System.IO.File]::Open($file, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::ReadWrite)
  try { (Get-FileHash -InputStream $stream -Algorithm SHA256).Hash }
  finally { $stream.Dispose() }
}

function Optional-Hash([string]$file) {
  if (Test-Path -LiteralPath $file) { Hash $file }
}

function Setup-MutexPresent {
  $mutex = $null
  try {
    $mutex = [System.Threading.Mutex]::OpenExisting('Global\HAK_LuongOffline_Setup_Mutex')
    return $true
  } catch [System.Threading.WaitHandleCannotBeOpenedException] {
    return $false
  } finally {
    if ($mutex) { $mutex.Dispose() }
  }
}

function InstalledVersion {
  (Get-Item -LiteralPath $appExe).VersionInfo.ProductVersion
}

function Setup-Registration {
  $uninstallPaths = @(
    'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*'
    'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*'
    'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*'
  )
  $uninstallPrefix = '"' + $installDir + '\'
  $items = Get-ItemProperty -Path $uninstallPaths -ErrorAction SilentlyContinue |
    Where-Object { ([string]$_.UninstallString).StartsWith($uninstallPrefix, [StringComparison]::OrdinalIgnoreCase) } |
    Sort-Object PSPath |
    Select-Object PSPath, DisplayName, DisplayVersion, InstallLocation, UninstallString, QuietUninstallString, DisplayIcon
  $folders = 'Programs', 'DesktopDirectory', 'CommonPrograms', 'CommonDesktopDirectory'
  $shortcuts = @(foreach ($folder in $folders) {
    $path = [Environment]::GetFolderPath($folder)
    if (-not $path) { continue }
    # Both pinned installers use this localized shortcut name and Start menu folder.
    $relative = if ($folder -match 'Programs') { 'HAK\Tính Lương HAK.lnk' } else { 'Tính Lương HAK.lnk' }
    $link = Join-Path $path $relative
    if (Test-Path -LiteralPath $link -PathType Leaf) {
      [ordered]@{ folder = $folder; path = $link; sha256 = Hash $link }
    }
  })
  [ordered]@{ registry = @($items); shortcuts = $shortcuts } | ConvertTo-Json -Compress -Depth 5
}

function Require-InstalledRegistration([string]$registration, [switch]$RequireLinks) {
  $found = $registration | ConvertFrom-Json
  Check ($found.registry.Count -gt 0) 'No uninstall registration points to the actual fixture installation'
  if ($RequireLinks) {
    Check ($found.shortcuts.folder -match 'Programs') 'The configured Start menu shortcut is absent'
    Check ($found.shortcuts.folder -match 'DesktopDirectory') 'The configured desktop shortcut is absent'
  }
}

function Set-RollbackFixtureLinks {
  $registration = Setup-Registration | ConvertFrom-Json
  $perUser = $registration.registry.UninstallString -match '/currentuser\b'
  $programs = [Environment]::GetFolderPath($(if ($perUser) { 'Programs' } else { 'CommonPrograms' }))
  $desktop = [Environment]::GetFolderPath($(if ($perUser) { 'DesktopDirectory' } else { 'CommonDesktopDirectory' }))
  Check ($programs -and $desktop) 'The runner is missing the installer shell shortcut directories'
  $startMenu = Join-Path $programs 'HAK'
  New-Item -ItemType Directory -Path $startMenu,$desktop -Force | Out-Null
  $paths = (Join-Path $startMenu 'Tính Lương HAK.lnk'), (Join-Path $desktop 'Tính Lương HAK.lnk')
  $shell = New-Object -ComObject WScript.Shell
  foreach ($linkPath in $paths) {
    if (-not (Test-Path -LiteralPath $linkPath)) {
      $link = $shell.CreateShortcut($linkPath)
      $link.TargetPath = $appExe
      $link.WorkingDirectory = $installDir
      $link.Description = 'Previous-version Windows rollback fixture'
      $link.Save()
      Write-Host "Seeded existing-user shortcut fixture: $linkPath"
    }
  }
}

function Setup-Journal {
  if (-not (Test-Path -LiteralPath $journal)) { return }
  try { Get-Content -LiteralPath $journal -Raw | ConvertFrom-Json }
  catch { Write-Verbose "Journal was replaced while being read: $_" }
}

function Silent-Setup([string]$file) {
  $p = Start-Process -FilePath $file -ArgumentList "/S /D=$installDir" -PassThru
  try {
    Check ($p.WaitForExit(240000)) 'Silent Setup timeout'
    return $p.ExitCode
  } finally {
    if (-not $p.HasExited) { $p.Kill($true); [void]$p.WaitForExit(5000) }
  }
}

function Await-SetupMarker($p) {
  $deadline = (Get-Date).AddSeconds(40)
  while ((Get-Date) -lt $deadline) {
    if ((Test-Path -LiteralPath $guard) -and (Controls $p.Id)) { return }
    Check (-not $p.HasExited) 'Setup exited before creating its guard and wizard'
    Start-Sleep -Milliseconds 250
  }
  throw 'Setup never showed a wizard with its guard present'
}

function Probe-StartupAfterSetup([string]$label = 'after-setup') {
  $before = Hash $database
  $output = Join-Path $OutDir "sqlite-selftest-$label.json"
  $saved = $env:HAK_SQLITE_SELFTEST
  try {
    $env:HAK_SQLITE_SELFTEST = $output
    $proc = Start-Process -FilePath $appExe -PassThru
  } finally {
    $env:HAK_SQLITE_SELFTEST = $saved
  }
  try {
    Check ($proc.WaitForExit(15000) -and $proc.ExitCode -eq 0) 'Installed app did not recover startup after Setup released the fence'
    $result = Get-Content -LiteralPath $output -Raw | ConvertFrom-Json
    Check ($result.ok -and $result.packaged) 'Packaged app did not reach its clean SQLite self-test after releasing the fence'
    Check ((Hash $database) -eq $before) 'SQLite profile changed during the separate packaged self-test'
    'Packaged app reached its SQLite startup probe after the Setup lock was released'
  } finally {
    if (-not $proc.HasExited) { $proc.Kill(); [void]$proc.WaitForExit(3000) }
  }
}

function Probe-CandidateSingleton {
  $secondBoot = Join-Path $OutDir 'sqlite-selftest-bypassed-singleton.json'
  Check (-not (Test-Path -LiteralPath $secondBoot)) 'The candidate duplicate-start sentinel already exists'
  $first = Start-Process -FilePath $appExe -PassThru
  $second = $null
  try {
    $deadline = (Get-Date).AddSeconds(30)
    do {
      Check (-not $first.HasExited) 'The first candidate app exited before reaching its initial window'
      $windows = @(Controls $first.Id | Where-Object { $_.H -eq $_.Top })
      if ($windows.Count -eq 0) { Start-Sleep -Milliseconds 250 }
    } while ($windows.Count -eq 0 -and (Get-Date) -lt $deadline)
    Check ($windows.Count -eq 1) 'Expected one initial packaged candidate window before duplicate launch'
    $watchFiles = @(
      $database
      "$database-wal"
      (Join-Path $profile 'companies.json')
      (Join-Path $profile 'companies.json.lkg')
      (Join-Path $profile 'companies.journal.jsonl')
    )
    $before = @($watchFiles | ForEach-Object { if (Test-Path -LiteralPath $_) { Hash $_ } else { 'ABSENT' } })
    Start-Sleep -Milliseconds 750
    $settled = @($watchFiles | ForEach-Object { if (Test-Path -LiteralPath $_) { Hash $_ } else { 'ABSENT' } })
    Check (($before -join ';') -eq ($settled -join ';')) 'The first candidate modified the profile before the duplicate launch'
    $savedSelftest = $env:HAK_SQLITE_SELFTEST
    try {
      $env:HAK_SQLITE_SELFTEST = $secondBoot
      $second = Start-Process -FilePath $appExe -PassThru
    } finally {
      $env:HAK_SQLITE_SELFTEST = $savedSelftest
    }
    Check ($second.WaitForExit(15000) -and $second.ExitCode -eq 0) 'Duplicate candidate app did not exit cleanly'
    $afterWindows = @(Controls $first.Id | Where-Object { $_.H -eq $_.Top })
    Check ((-not $first.HasExited) -and $afterWindows.Count -eq 1 -and $afterWindows[0].H -eq $windows[0].H) 'Duplicate launch displaced the first candidate process or window'
    $after = @($watchFiles | ForEach-Object { if (Test-Path -LiteralPath $_) { Hash $_ } else { 'ABSENT' } })
    $changed = @(for ($i = 0; $i -lt $watchFiles.Count; $i++) {
      if ($before[$i] -ne $after[$i]) { Split-Path -Leaf $watchFiles[$i] }
    })
    $booted = Test-Path -LiteralPath $secondBoot
    Check (-not $booted -and $changed.Count -eq 0) "Duplicate candidate reached SQLite self-test=$booted; changed profile files: $($changed -join ', ')"
    'A second packaged candidate exited before SQLite startup. The first process, its initial window, SQLite and registry files remained intact.'
  } finally {
    if ($second -and -not $second.HasExited) { $second.Kill($true); [void]$second.WaitForExit(3000) }
    if (-not $first.HasExited) { $first.Kill($true); [void]$first.WaitForExit(3000) }
  }
}

function Probe-Abort([string]$mode, [string]$expectedAsar, [string]$expectedDb) {
  $beforeAsar = if ($expectedAsar) { $expectedAsar } else { Hash $asar }
  $beforeDb = if ($expectedDb) { $expectedDb } else { Hash $database }
  $p = Start-Process -FilePath $Setup -ArgumentList "/D=$installDir" -PassThru
  try {
    Await-SetupMarker $p
    Check (Setup-MutexPresent) 'The first Setup has no observable Windows mutex'
    if ($mode -eq 'launch-app') {
      $walBefore = Optional-Hash "$database-wal"
      $selfTestFile = Join-Path $OutDir 'sqlite-selftest-bypassed-fence.json'
      $savedOverride = $env:HAK_LICENSE_DIR
      $savedSelftest = $env:HAK_SQLITE_SELFTEST
      try {
        $env:HAK_LICENSE_DIR = Join-Path $root 'alternate-license-dir'
        # Setup must reject startup before the packaged SQLite boot self-test can write its sentinel.
        $env:HAK_SQLITE_SELFTEST = $selfTestFile
        $app = Start-Process -FilePath $appExe -PassThru
      } finally {
        $env:HAK_LICENSE_DIR = $savedOverride
        $env:HAK_SQLITE_SELFTEST = $savedSelftest
      }
      try {
        $sawDialog = $false
        $deadline = (Get-Date).AddSeconds(25)
        while (-not $app.HasExited -and (Get-Date) -lt $deadline) {
          $controls = @(Controls $app.Id)
          $warning = $controls | Where-Object {
            $_.Text -match 'Cài đặt Tính Lương HAK|Bộ cài Tính Lương HAK đang chạy|Không kiểm tra được khóa cài đặt' -or
            ($_.Cls -eq '#32770' -and $_.Text -eq 'Error')
          } | Select-Object -First 1
          if ($warning) {
            # Windows TaskDialog can expose only a generic caption and an ID=0 native button.
            # Controls enumerates this fixture process alone; the required exit code still distinguishes the fence.
            $blocked = $controls | Where-Object {
              $_.Cls -eq 'Button' -and ($_.Id -eq 1 -or $_.Text -match '^&?OK$') -and $_.Top -eq $warning.Top
            } | Select-Object -First 1
            if ($blocked) {
              if (-not $sawDialog) { Shot 'simultaneous-launch-blocked' }
              $sawDialog = $true
              Click $blocked
            }
          }
          Start-Sleep -Milliseconds 250
        }
        if (-not $app.HasExited) { Dump $app.Id 'simultaneous-launch-still-running'; Shot 'simultaneous-launch-still-running' }
        $cleanupDeadline = (Get-Date).AddSeconds(3)
        do {
          $running = @(Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $appExe })
          if ($app.HasExited -and $running.Count -gt 0) { Start-Sleep -Milliseconds 100 }
        } while ($app.HasExited -and $running.Count -gt 0 -and (Get-Date) -lt $cleanupDeadline)
        $observations = [ordered]@{
          setupPid = $p.Id; appPid = $app.Id; windowObserved = $sawDialog
          setupAlive = -not $p.HasExited; mutexPresent = Setup-MutexPresent
          appExited = $app.HasExited; exitCode = if ($app.HasExited) { $app.ExitCode }
          livingAppProcesses = @($running | ForEach-Object { $_.Id })
          sqliteUnchanged = ((Hash $database) -eq $beforeDb) -and ((Optional-Hash "$database-wal") -eq $walBefore)
          selfTestStarted = Test-Path -LiteralPath $selfTestFile
        }
        $details = $observations | ConvertTo-Json -Compress
        $details | Set-Content -LiteralPath (Join-Path $OutDir 'simultaneous-launch.json') -Encoding utf8
        Write-Host $details
        Check ($observations.setupAlive -and $observations.mutexPresent) 'The Setup fence must still be held during the app startup probe'
        Check ($observations.appExited -and $observations.exitCode -eq 32 -and $running.Count -eq 0) "Candidate did not exit with the Setup lock status: $details"
        Check ($observations.sqliteUnchanged -and -not $observations.selfTestStarted) "Candidate crossed the Setup fence and reached SQLite: $details"
      } finally {
        if (-not $app.HasExited) { $app.Kill(); [void]$app.WaitForExit(3000) }
      }
    } elseif ($mode -eq 'setup-twice') {
      $second = Start-Process -FilePath $Setup -ArgumentList "/S /D=$installDir" -PassThru
      try {
        Check ($second.WaitForExit(20000) -and $second.ExitCode -ne 0) 'The second Setup was not refused'
        Check ((-not $p.HasExited) -and (Setup-MutexPresent)) 'The second Setup disturbed the first Setup mutex'
        Check ((Hash $asar) -eq $beforeAsar -and (Hash $database) -eq $beforeDb) 'The second Setup changed the installed payload or SQLite'
        Write-Host "First Setup PID $($p.Id), second PID $($second.Id), second exit $($second.ExitCode), mutex retained"
      } finally {
        if (-not $second.HasExited) { $second.Kill(); [void]$second.WaitForExit(3000) }
      }
    }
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
    if ($mode -eq 'launch-app') { 'App launch refused with exit 32; no app process or SQLite startup; the first Setup retained its lock' }
    elseif ($mode -eq 'setup-twice') { 'The second Setup was refused without changing the installed payload, SQLite or first lock' }
    else { 'Setup exited and released guard; app.asar and SQLite unchanged' }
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

Case 'TC-64-Duplicate-launch-on-stable-baseline' {
  $overlapResult = Get-Content -LiteralPath (Join-Path $OutDir 'simultaneous-write.json') -Raw | ConvertFrom-Json
  $duplicate = $overlapResult.duplicateApp
  Check ($duplicate.code -eq 0 -and $duplicate.stableMainUnaffected -and $duplicate.singleWindowSet) 'Duplicate stable launch did not preserve one app process and window set'
  Check $duplicate.sqliteUnchanged 'Stable predecessor SQLite business records or audit changed during duplicate start'
  "A second stable launch exited without opening another window or changing SQLite rows; data_version unchanged=$($duplicate.dataVersionUnchanged)"
}

Case 'TC-30-Cancel-GUI-before-install' { Probe-Abort 'cancel' }

Case "TC-66-LU-24-Real-stable-to-candidate-$Suite" {
  $writerScript = Join-Path $PSScriptRoot 'setup-wal-813.cjs'
  $ready = Join-Path $root 'wal-size'
  $resume = Join-Path $root 'wal-close'
  $writer = Start-Process -FilePath node -ArgumentList "`"$writerScript`" hold `"$database`" `"$ready`" `"$resume`"" -PassThru
  try {
    for ($i = 0; $i -lt 60 -and -not (Test-Path -LiteralPath $ready); $i++) {
      Check (-not $writer.HasExited) 'WAL fixture writer failed to start'
      Start-Sleep -Milliseconds 250
    }
    Check (Test-Path -LiteralPath $ready) 'Fixture did not create uncheckpointed WAL'
    $bytes = Get-Content -LiteralPath $ready -Raw
    $before = Hash $database
    $beforeWal = Hash "$database-wal"
    if ($Suite -eq 'gui') {
      Run-Setup 'TC-66-production-2138-to-candidate' $installDir '' 'update' | Out-Host
    } else {
      $code = Silent-Setup $Candidate
      Check ($code -eq 0) "Silent production-predecessor upgrade failed (exit $code)"
    }
    Check ((InstalledVersion) -match $candidateVersionPattern) "Upgrade did not install candidate $CandidateVersion"
    Check ((Hash $database) -eq $before -and (Hash "$database-wal") -eq $beforeWal) 'Upgrade changed the staged SQLite or WAL before activation'
    node $writerScript inspect $database | Out-Host
    Check ($LASTEXITCODE -eq 0) 'SQLite integrity or committed WAL row verification failed'
    "Upgraded real v2.1.38 to pinned $CandidateVersion; SQLite and $bytes WAL bytes unchanged before production activation"
  } finally {
    New-Item -ItemType File -Force $resume | Out-Null
    if (-not $writer.WaitForExit(5000)) { $writer.Kill() }
  }
}

if ($results.Where({ $_.result -eq 'FAIL' }).Count) { exit 1 }

if ($Suite -eq 'gui') {
  Case 'TC-30-GUI-uninstall-and-reinstall-preserves-fixture' {
    $before = Hash $database
    $guiBaseline = Setup-Registration
    Set-Content -LiteralPath (Join-Path $OutDir 'gui-uninstall-registration-baseline.json') -Value $guiBaseline -Encoding utf8
    Require-InstalledRegistration $guiBaseline
    $uninstaller = Get-ChildItem -LiteralPath $installDir -Filter 'Uninstall*.exe' | Select-Object -First 1
    Check ($null -ne $uninstaller) 'Installed GUI uninstaller is absent'
    # Use the runner's installed NSIS executable without its temporary self-copy so
    # the Win32 GUI probe can follow the same PID through the uninstall wizard.
    $registered = $guiBaseline | ConvertFrom-Json
    $scope = if ($registered.registry.UninstallString -match '/allusers\b') { '/allusers' } else { '/currentuser' }
    $p = Start-Process -FilePath $uninstaller.FullName -ArgumentList "$scope _?=$installDir" -PassThru
    $continued = $false
    $deadline = (Get-Date).AddMinutes(2)
    try {
      while (-not $p.HasExited -and (Get-Date) -lt $deadline) {
        $controls = @(Controls $p.Id)
        if ($controls.Count) { Dump $p.Id 'TC-30-gui-uninstall-controls' }
        $button = $controls | Where-Object {
          $_.Cls -eq 'Button' -and $_.On -and $_.Id -eq 1
        } | Select-Object -First 1
        if ($button) {
          $uninstallWizard = $controls | Where-Object { $_.H -eq $_.Top -and $_.Text -match 'Uninstall|Gỡ cài đặt' }
          $remove = $button.Text -match '^&?(Uninstall|Gỡ|Xóa|Remove)'
          $next = $button.Text -match '^&?(Next|Tiếp|OK)'
          $finish = $button.Text -match '^&?(Finish|Hoàn|Close|Đóng)'
          if (($remove -or ($next -and $uninstallWizard)) -and -not $continued) {
            $continued = $true
            Shot 'TC-30-gui-uninstall-confirm'
          }
          if ($remove -or $next -or $finish) {
            Click $button
          }
        }
        Start-Sleep -Milliseconds 500
      }
      if (-not $p.HasExited) {
        Dump $p.Id 'TC-30-gui-uninstall-timeout-controls'
        Shot 'TC-30-gui-uninstall-timeout'
      }
      Check ($p.HasExited -and $p.ExitCode -eq 0 -and $continued) "GUI uninstall wizard did not complete (exited=$($p.HasExited), code=$($p.ExitCode), confirmationClicked=$continued)"
    } finally {
      if (-not $p.HasExited) { $p.Kill($true); [void]$p.WaitForExit(3000) }
    }
    Check (-not (Test-Path -LiteralPath $appExe)) 'GUI removal left the application executable'
    $removed = Setup-Registration | ConvertFrom-Json
    Check ($removed.registry.Count -eq 0) 'GUI removal left an uninstall registration'
    Check ($removed.shortcuts.Count -eq 0) 'GUI removal left a shortcut to the removed application'
    Check ((Hash $database) -eq $before) 'GUI removal changed SQLite'
    # A direct _?= probe can leave the executable that Windows was running.
    Remove-Item -LiteralPath $uninstaller.FullName -Force -ErrorAction SilentlyContinue
    Run-Setup 'TC-30-gui-reinstall-after-removal' $installDir '' 'new' | Out-Host
    Check ((InstalledVersion) -match $candidateVersionPattern) "GUI reinstall did not restore candidate $CandidateVersion"
    $reinstalled = Setup-Registration
    Set-Content -LiteralPath (Join-Path $OutDir 'gui-reinstalled-registration.json') -Value $reinstalled -Encoding utf8
    Require-InstalledRegistration $reinstalled
    Check ((Hash $database) -eq $before) 'GUI reinstall changed SQLite before production activation'
    'Used the visible uninstall and fresh-install wizards; executable and registration were removed, the candidate was reinstalled, and SQLite stayed unchanged.'
  }
  if ($results.Where({ $_.result -eq 'FAIL' }).Count) { exit 1 }
  exit 0
}

Case 'Repair-same-version-reinstall-application-file' {
  $before = Hash $database
  $expected = Hash $asar
  $backup = Join-Path $root 'app.asar.original'
  Move-Item -LiteralPath $asar -Destination $backup
  try {
    $code = Silent-Setup $Candidate
    Check ($code -eq 0 -and (Hash $asar) -eq $expected) "Reinstall failed to restore package (exit $code)"
    Check ((Hash $database) -eq $before) 'Same-version reinstall changed staged SQLite'
    'Silent same-version reinstall restored app.asar; SQLite unchanged'
  } finally {
    if (-not (Test-Path -LiteralPath $asar)) { Move-Item -LiteralPath $backup -Destination $asar }
  }
}

Case 'TC-30-Uninstall-and-reinstall-preserves-fixture' {
  $before = Hash $database
  $uninstaller = Get-ChildItem -LiteralPath $installDir -Filter 'Uninstall*.exe' | Select-Object -First 1
  Check ($null -ne $uninstaller) 'Uninstaller absent'
  $p = Start-Process -FilePath $uninstaller.FullName -ArgumentList "/S _?=$installDir" -PassThru
  try {
    Check ($p.WaitForExit(120000) -and $p.ExitCode -eq 0 -and -not (Test-Path -LiteralPath $appExe)) 'Silent uninstall failed'
  } finally {
    if (-not $p.HasExited) { $p.Kill($true); [void]$p.WaitForExit(5000) }
  }
  Check ((Hash $database) -eq $before) 'Uninstall changed staged SQLite'
  $code = Silent-Setup $Candidate
  Check ($code -eq 0 -and (InstalledVersion) -match $candidateVersionPattern) "Reinstall failed (exit $code)"
  Check ((Hash $database) -eq $before) 'Reinstall changed staged SQLite'
  'Pinned candidate uninstalled and reinstalled; SQLite unchanged'
}

if ($VerifyLaunchBlocked) {
  Case 'TC-64-Installed-candidate-start-during-Setup' { Probe-Abort 'launch-app' }
  Case 'TC-64-Candidate-starts-after-Setup-fence-released' { Probe-StartupAfterSetup }
  Case 'TC-64-Installed-candidate-refuses-duplicate-launch' { Probe-CandidateSingleton }
  Case 'TC-64-Second-Setup-refused' { Probe-Abort 'setup-twice' }
  Case 'TC-64-Legacy-stale-marker-does-not-trust-live-PID' {
    Check (-not (Setup-MutexPresent) -and -not (Test-Path -LiteralPath $guard)) 'Fixture must start without any live Setup'
    @{ pid = $PID; version = 1 } | ConvertTo-Json -Compress | Set-Content -LiteralPath $guard -Encoding ascii
    Probe-Abort 'cancel'
    Check (-not (Test-Path -LiteralPath $guard)) 'The stale marker was not cleaned up'
    'Setup reclaimed a legacy marker containing an unrelated live PID because no Setup mutex owner existed'
  }
}

Case 'TC-64-Forced-stop-releases-Setup-guard' { Probe-Abort 'kill' }
# A failed historical installer can leave the test guard. Reset only this runner fixture so the next cases are independent.
if (Test-Path -LiteralPath $guard) { Remove-Item -LiteralPath $guard -Force }

Case 'Rollback-binary-to-verified-stable-installer' {
  $before = Hash $database
  $code = Silent-Setup $Previous
  Check ($code -eq 0 -and (InstalledVersion) -match '^2\.1\.38(\.|$)') "Stable reinstallation for rollback failed (exit $code)"
  Check ((Hash $database) -eq $before) 'Binary rollback changed staged SQLite'
  Set-RollbackFixtureLinks
  'Verified previous binary restored; SQLite unchanged. Does not exercise automatic rollback during extraction'
}

Case 'Setup-refuses-a-full-installation-volume' {
  $vhd = Join-Path $root 'qa-full-disk.vhd'
  $commands = Join-Path $root 'create-qa-vhd.txt'
  if (Test-Path -LiteralPath $vhd) { throw "Fixture virtual disk already exists" }
  "create vdisk file=`"$vhd`" maximum=96 type=expandable" | Set-Content -LiteralPath $commands -Encoding ascii
  diskpart /s $commands | Out-Host
  Check ($LASTEXITCODE -eq 0 -and (Test-Path -LiteralPath $vhd)) 'Windows Runner did not create its isolated test VHD'
  try {
    $disk = Mount-DiskImage -ImagePath $vhd -PassThru | Get-Disk
    Check ($disk.PartitionStyle -eq 'RAW' -and $disk.Size -lt 100MB) 'Refusing to format a disk that does not match the empty fixture VHD'
    Initialize-Disk -Number $disk.Number -PartitionStyle MBR | Out-Null
    $partition = New-Partition -DiskNumber $disk.Number -UseMaximumSize -AssignDriveLetter
    Format-Volume -Partition $partition -FileSystem NTFS -NewFileSystemLabel 'HAK_QA_FULL' -Confirm:$false | Out-Null
    $volume = Get-Volume -DriveLetter $partition.DriveLetter
    $target = Join-Path ($partition.DriveLetter + ':\') 'Tinh Luong HAK'
    $remaining = [long]$volume.SizeRemaining
    Check ($remaining -gt 0 -and $remaining -lt 100MB) 'Fixture volume is not smaller than the pinned installer payload'
    $oldProgram = Hash $asar
    $dataBefore = Hash $database
    $process = Start-Process -FilePath $Candidate -ArgumentList "/S /D=$target" -PassThru
    try {
      Check ($process.WaitForExit(60000)) 'Setup did not reject the insufficient target space promptly'
      $oldPreserved = (Test-Path -LiteralPath $asar) -and ((Hash $asar) -eq $oldProgram)
      $fixturePreserved = (Hash $database) -eq $dataBefore
      $partialPayload = Test-Path -LiteralPath (Join-Path $target 'resources\app.asar')
      $details = "exit=$($process.ExitCode); target=$target; bytesFreeBefore=$remaining; oldAsarPreserved=$oldPreserved; sqlitePreserved=$fixturePreserved; targetHasAsar=$partialPayload"
      Write-Host $details
      Check ($process.ExitCode -ne 0 -and $oldPreserved -and $fixturePreserved -and -not $partialPayload) "Low-space safety check failed: $details"
      $details
    } finally {
      if (-not $process.HasExited) { $process.Kill() }
    }
  } finally {
    Dismount-DiskImage -ImagePath $vhd -ErrorAction SilentlyContinue | Out-Null
  }
}

if ($VerifyLaunchBlocked) {
  Case 'Forced-stop-during-extraction-no-data-change' {
    $target = if ($Transactional) { $installDir } else { Join-Path $root 'interrupted-extraction' }
    $targetAsar = Join-Path $target 'resources\app.asar'
    $beforeDb = Hash $database
    $beforeProgram = Hash $asar
    $beforeRegistration = Setup-Registration
    Require-InstalledRegistration $beforeRegistration -RequireLinks
    $p = Start-Process -FilePath $Candidate -ArgumentList "/S /D=$target" -PassThru
    try {
      $observedAsar = $null
      $staging = $false
      $deadline = (Get-Date).AddSeconds(60)
      while (-not $p.HasExited -and (Get-Date) -lt $deadline) {
        $transaction = Setup-Journal
        if ($transaction -and $transaction.target -eq $target -and $transaction.phase -eq 'staging' -and
            $transaction.stage -and $transaction.stage.StartsWith("$root\", [StringComparison]::OrdinalIgnoreCase)) {
          $stageAsar = Join-Path $transaction.stage 'resources\app.asar'
          if (Test-Path -LiteralPath $stageAsar) {
            $staging = $true
            $observedAsar = $stageAsar
            break
          }
        } elseif (-not $Transactional -and (Test-Path -LiteralPath $targetAsar)) {
          # Older EXEs extract straight into the target. Preserve the reproduction.
          $observedAsar = $targetAsar
          break
        }
        Start-Sleep -Milliseconds 40
      }
      Check (-not $p.HasExited -and $null -ne $observedAsar) 'Never observed extraction while Setup was still running'
      Check (-not $Transactional -or $staging) 'The transactional installer extracted outside its staging directory'
      $observedBytes = (Get-Item -LiteralPath $observedAsar).Length
      $p.Kill($true)
      Check ($p.WaitForExit(5000)) 'Interrupted Setup did not exit'
      $fixturePreserved = (Hash $database) -eq $beforeDb
      $oldPreserved = (Test-Path -LiteralPath $asar) -and ((Hash $asar) -eq $beforeProgram)
      $lockCleared = (-not (Test-Path -LiteralPath $guard)) -and (-not (Setup-MutexPresent))
      $registrationPreserved = (Setup-Registration) -eq $beforeRegistration
      $details = "staged=$staging; observedAsarBytes=$observedBytes; oldAsarPreserved=$oldPreserved; sqlitePreserved=$fixturePreserved; setupLockCleared=$lockCleared; registrationPreserved=$registrationPreserved"
      Write-Host $details
      Check ($fixturePreserved -and $lockCleared) "Interrupted extraction did not leave safe data and lock state: $details"
      Check $oldPreserved "Old executable unavailable after interrupted extraction; automatic rollback not proven: $details"
      Check $registrationPreserved "Interrupted extraction changed shortcuts or uninstall registration: $details"
      if ($staging) {
        Check (Test-Path -LiteralPath $journal) 'Expected the interrupted transaction journal'
        Probe-Abort 'cancel' | Out-Host
        Check (-not (Test-Path -LiteralPath $journal)) 'Restarted Setup did not recover the interrupted journal before its wizard'
        Check ((Hash $asar) -eq $beforeProgram -and (Hash $database) -eq $beforeDb) 'Recovered program or SQLite differs from the pre-upgrade snapshot'
        Check ((Setup-Registration) -eq $beforeRegistration) 'Recovery changed shortcuts or uninstall registration'
      }
      $details
    } finally {
      if (-not $p.HasExited) { $p.Kill(); [void]$p.WaitForExit(3000) }
    }
  }
}

if ($Transactional) {
  Case 'Forced-stop-after-cutover-recovers-program-and-metadata' {
    $beforeDb = Hash $database
    $beforeProgram = Hash $asar
    $beforeRegistration = Setup-Registration
    Require-InstalledRegistration $beforeRegistration -RequireLinks
    Set-Content -LiteralPath (Join-Path $OutDir 'post-cutover-registration-baseline.json') -Value $beforeRegistration -Encoding utf8
    $p = Start-Process -FilePath $Candidate -ArgumentList "/S /D=$installDir" -PassThru
    try {
      $interrupted = $null
      $deadline = (Get-Date).AddSeconds(125)
      while (-not $p.HasExited -and (Get-Date) -lt $deadline) {
        $state = Setup-Journal
        if ($state -and $state.target -eq $installDir -and $state.phase -eq 'activating' -and
            $state.backup -and $state.backup.StartsWith("$installDir.hak-stage-", [StringComparison]::OrdinalIgnoreCase) -and
            (Test-Path -LiteralPath (Join-Path $state.backup 'resources\app.asar')) -and
            (Test-Path -LiteralPath (Join-Path $installDir 'hak-payload.json'))) {
          $interrupted = $state
          $p.Kill($true)
          break
        }
        Start-Sleep -Milliseconds 30
      }
      Check ($null -ne $interrupted -and $p.WaitForExit(5000)) 'Never interrupted Setup after program cutover but before commit'
      $record = Setup-Journal
      Check ($record -and $record.phase -eq 'activating') 'Timed interruption did not leave the uncommitted activating journal'
      Check ((Hash (Join-Path $interrupted.backup 'resources\app.asar')) -eq $beforeProgram) 'Previous app payload not preserved in cutover backup'
      Check ((Hash $database) -eq $beforeDb) 'Cutover changed the SQLite profile'
      Check (-not (Setup-MutexPresent)) 'Setup mutex survived the killed process'
      $savedRegistration = $beforeRegistration | ConvertFrom-Json
      foreach ($link in $savedRegistration.shortcuts) {
        Check ($record.links.path -contains $link.path) "Recovery journal did not capture shortcut $($link.path)"
      }
      # Simulate metadata partially written before interruption, so comparing
      # equal states cannot pass unless recovery actually restores those values.
      Set-ItemProperty -LiteralPath $savedRegistration.registry[0].PSPath -Name DisplayVersion -Value 'QA-interrupted-cutover'
      foreach ($link in $savedRegistration.shortcuts) { Remove-Item -LiteralPath $link.path -Force }
      Check ((Setup-Registration) -ne $beforeRegistration) 'Interrupted fixture metadata was not perturbed'
      Probe-Abort 'cancel' $beforeProgram $beforeDb | Out-Host
      Check ((Hash $asar) -eq $beforeProgram -and (Hash $database) -eq $beforeDb) 'Restarted Setup failed to restore previous payload and SQLite'
      $afterRegistration = Setup-Registration
      Set-Content -LiteralPath (Join-Path $OutDir 'post-cutover-registration-recovered.json') -Value $afterRegistration -Encoding utf8
      Check ($afterRegistration -eq $beforeRegistration) 'Restarted Setup failed to restore shortcuts and uninstall registration'
      Check ((-not (Test-Path -LiteralPath $journal)) -and (-not (Test-Path -LiteralPath $interrupted.stage)) -and
        (-not (Test-Path -LiteralPath $interrupted.backup))) 'Automatic rollback did not clear its interrupted journal and temporary directories'
      Probe-StartupAfterSetup 'after-automatic-rollback' | Out-Host
      'Interrupted cutover recovered a runnable prior program, SQLite, shortcuts and uninstall metadata on the next Setup start'
    } finally {
      if (-not $p.HasExited) { $p.Kill($true); [void]$p.WaitForExit(3000) }
    }
  }
}

if ($results.Where({ $_.result -eq 'FAIL' }).Count) { exit 1 }
