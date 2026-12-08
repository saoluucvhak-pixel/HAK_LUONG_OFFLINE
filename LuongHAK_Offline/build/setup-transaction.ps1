param(
  [Parameter(Mandatory)][ValidateSet('Recover','Prepare','Verify','Activate','Commit')][string]$Action,
  [Parameter(Mandatory)][string]$StateRoot,
  [string]$Target = '-',
  [string]$Stage = '-',
  [ValidateSet('CurrentUser','all')][string]$InstallMode = 'CurrentUser',
  [ValidateSet('none','new','update')][string]$Enrollment = 'none',
  [string]$InstallKey,
  [string]$UninstallKey,
  [string]$Executable,
  [string]$Uninstaller,
  [string]$ExpectedVersion,
  [string]$OldStart = '-',
  [string]$NewStart = '-',
  [string]$OldDesktop = '-',
  [string]$NewDesktop = '-'
)
$ErrorActionPreference = 'Stop'
$utf8 = [Text.UTF8Encoding]::new($false)
$maxJournalBytes = 16MB # Covers encoded shortcut and activation snapshots plus registry metadata.
$StateRoot = [IO.Path]::GetFullPath($StateRoot).TrimEnd('\')
$stateDir = Join-Path $StateRoot 'setup-transaction'
$journal = Join-Path $stateDir 'journal.json'
$pending = Join-Path $StateRoot 'install-pending'

function Safe-DirectoryPath([string]$value) {
  $full = [IO.Path]::GetFullPath($value).TrimEnd('\')
  if ($full -notmatch '^[A-Za-z]:\\.+' -or $full.StartsWith($StateRoot + '\', [StringComparison]::OrdinalIgnoreCase)) {
    throw 'Invalid or protected Setup destination'
  }
  for ($current = $full; $current; $current = [IO.Path]::GetDirectoryName($current)) {
    if ([IO.Directory]::Exists($current) -and ([IO.File]::GetAttributes($current) -band [IO.FileAttributes]::ReparsePoint)) {
      throw 'Setup destination may not traverse a junction or symlink'
    }
  }
  return $full
}

function Write-Durable([string]$file, [byte[]]$bytes) {
  $temp = $file + '.tmp-' + [Guid]::NewGuid().ToString('N')
  try {
    $stream = [IO.FileStream]::new($temp, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::None, 4096, [IO.FileOptions]::WriteThrough)
    try { $stream.Write($bytes, 0, $bytes.Length); $stream.Flush($true) }
    finally { $stream.Dispose() }
    if ([IO.File]::Exists($file)) { [IO.File]::Replace($temp, $file, [NullString]::Value) }
    else { [IO.File]::Move($temp, $file) }
    $installed = [IO.FileStream]::new($file, [IO.FileMode]::Open, [IO.FileAccess]::ReadWrite, [IO.FileShare]::Read, 4096, [IO.FileOptions]::WriteThrough)
    try { $installed.Flush($true) }
    finally { $installed.Dispose() }
  } finally {
    if ([IO.File]::Exists($temp)) { [IO.File]::Delete($temp) }
  }
}

function Save-Journal($state) {
  $bytes = $utf8.GetBytes(($state | ConvertTo-Json -Depth 12 -Compress))
  if ($bytes.Length -gt $maxJournalBytes) { throw 'Setup recovery journal exceeds its size limit' }
  Write-Durable $journal $bytes
}

function Read-SetupJournal {
  try {
    $directoryAttributes = [IO.File]::GetAttributes($stateDir)
    if (-not ($directoryAttributes -band [IO.FileAttributes]::Directory) -or
        ($directoryAttributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'Invalid Setup recovery journal directory' }
    $attributes = [IO.File]::GetAttributes($journal)
  } catch [IO.FileNotFoundException], [IO.DirectoryNotFoundException] { return $null }
  if ($attributes -band ([IO.FileAttributes]::Directory -bor [IO.FileAttributes]::ReparsePoint)) {
    throw 'Invalid Setup recovery journal file'
  }
  $stream = [IO.File]::Open($journal, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::Read)
  try {
    if ($stream.Length -eq 0 -or $stream.Length -gt $maxJournalBytes) { throw 'Invalid Setup recovery journal size' }
    $bytes = [byte[]]::new([int]$stream.Length)
    $read = 0
    while ($read -lt $bytes.Length) {
      $count = $stream.Read($bytes, $read, $bytes.Length - $read)
      if ($count -eq 0) { throw 'Setup recovery journal changed while reading' }
      $read += $count
    }
    if ($stream.ReadByte() -ne -1) { throw 'Setup recovery journal changed while reading' }
  } finally { $stream.Dispose() }
  $text = [Text.UTF8Encoding]::new($false, $true).GetString($bytes).TrimStart([char]0xFEFF).TrimStart()
  if (-not $text.StartsWith('{')) { throw 'Setup recovery journal must contain an object' }
  $record = ConvertFrom-Json -InputObject $text
  if ($record -isnot [pscustomobject]) { throw 'Setup recovery journal must contain an object' }
  return $record
}

function Confirm-Paths($state) {
  $state.target = Safe-DirectoryPath $state.target
  $state.stage = Safe-DirectoryPath $state.stage
  $state.backup = Safe-DirectoryPath $state.backup
  if ($state.version -ne 1 -or $state.phase -notin @('staging','activating','committed') -or
      $state.sha256 -cnotmatch '^[a-f0-9]{64}$' -or
      $state.uninstallerSha256 -cnotmatch '^[a-f0-9]{64}$' -or
      $state.stage -notmatch ('^' + [regex]::Escape($state.target) + '\.hak-stage-[1-9]\d*$') -or
      $state.backup -ne ($state.stage + '.old')) { throw 'Unrecognized Setup recovery journal' }
}

function Get-Sha256([string]$file) {
  $algorithm = [Security.Cryptography.SHA256]::Create()
  try {
    $stream = [IO.File]::OpenRead($file)
    try { return [BitConverter]::ToString($algorithm.ComputeHash($stream)).Replace('-', '').ToLowerInvariant() }
    finally { $stream.Dispose() }
  } finally { $algorithm.Dispose() }
}

function Get-Payload([string]$rootDir, [string]$expectedHash, [string]$expectedUninstallerHash, [switch]$VerifyFiles) {
  $manifest = Join-Path $rootDir 'hak-payload.json'
  if ((Get-Sha256 $manifest) -ine $expectedHash) { throw 'Payload manifest SHA256 mismatch' }
  $content = Get-Content -LiteralPath $manifest -Raw -Encoding UTF8 | ConvertFrom-Json
  $keys = @($content.files.PSObject.Properties.Name)
  if ($content.version -ne 1 -or $Executable -notin $keys -or 'resources/app.asar' -notin $keys -or
      -not [IO.File]::Exists((Join-Path $rootDir $Uninstaller))) { throw 'Required installer payload is incomplete' }
  if ($VerifyFiles -and (Get-Sha256 (Join-Path $rootDir $Uninstaller)) -ine $expectedUninstallerHash) {
    throw 'Packaged uninstaller SHA256 mismatch'
  }
  $allow = @('hak-payload.json', 'uninstallerIcon.ico', $Uninstaller)
  foreach ($entry in $content.files.PSObject.Properties) {
    $key = $entry.Name
    if ($key -notmatch '^[^\\:/]+(/[^\\:/]+)*$' -or ($key.Split('/') | Where-Object { $_ -eq '.' -or $_ -eq '..' })) {
      throw 'Invalid payload manifest entry'
    }
    if ($VerifyFiles) {
      $file = Join-Path $rootDir $key
      if ((Get-Sha256 $file) -ine $entry.Value) { throw "Payload SHA256 mismatch: $key" }
    }
    $allow += $key
  }
  return ,$allow
}

function Confirm-ProgramTree([string]$rootDir, $allowed) {
  $directories = [Collections.Generic.Stack[string]]::new()
  $directories.Push($rootDir)
  $fileSet = [Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
  foreach ($file in $allowed) { [void]$fileSet.Add([string]$file) }
  while ($directories.Count) {
    foreach ($entry in Get-ChildItem -LiteralPath ($directories.Pop()) -Force) {
      if ($entry.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Setup will not replace a linked program tree' }
      if ($entry.PSIsContainer) { $directories.Push($entry.FullName); continue }
      $rel = $entry.FullName.Substring($rootDir.Length + 1).Replace('\','/')
      if (-not $fileSet.Contains($rel)) { throw "Setup directory contains a file outside the application payload: $rel" }
    }
  }
}

function Registry-Base([string]$mode) {
  $hive = if ($mode -eq 'all') { [Microsoft.Win32.RegistryHive]::LocalMachine } else { [Microsoft.Win32.RegistryHive]::CurrentUser }
  return [Microsoft.Win32.RegistryKey]::OpenBaseKey($hive, [Microsoft.Win32.RegistryView]::Registry64)
}

function Registry-Snapshot($base, [string]$key) {
  $sub = $base.OpenSubKey($key)
  if (-not $sub) { return @{ present = $false; values = @() } }
  try {
    $values = foreach ($name in $sub.GetValueNames()) {
      @{ name = $name; kind = [string]$sub.GetValueKind($name); value = $sub.GetValue($name, $null, 'DoNotExpandEnvironmentNames') }
    }
    return @{ present = $true; values = @($values | Where-Object { $_ }) }
  } finally { $sub.Dispose() }
}

function Restore-Registry($base, [string]$key, $snapshot) {
  if (-not $snapshot.present) { $base.DeleteSubKeyTree($key, $false); return }
  $sub = $base.CreateSubKey($key)
  try {
    foreach ($name in $sub.GetValueNames()) { $sub.DeleteValue($name, $false) }
    foreach ($value in $snapshot.values) {
      $kind = [Microsoft.Win32.RegistryValueKind]$value.kind
      $data = switch ($kind) {
        { $_ -in @('Binary', 'None') } { ,([byte[]]$value.value) }
        MultiString { ,([string[]]$value.value) }
        DWord { [int]$value.value }
        QWord { [long]$value.value }
        default { [string]$value.value }
      }
      $sub.SetValue($value.name, $data, $kind)
    }
    $sub.Flush()
  } finally { $sub.Dispose() }
}

function Confirm-RegistrySnapshot($snapshot) {
  if ($snapshot -isnot [pscustomobject] -or $snapshot.present -isnot [bool] -or $snapshot.values -isnot [array] -or
      (-not $snapshot.present -and $snapshot.values.Count -ne 0)) { throw 'Invalid Setup registry snapshot' }
  $names = [Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
  foreach ($entry in $snapshot.values) {
    if ($entry -isnot [pscustomobject] -or $entry.name -isnot [string] -or $entry.name.Contains([char]0) -or
        -not $names.Add($entry.name) -or $entry.kind -isnot [string]) { throw 'Invalid Setup registry value' }
    $value = $entry.value
    switch -CaseSensitive ($entry.kind) {
      { $_ -cin @('String', 'ExpandString') } {
        if ($value -isnot [string] -or $value.Contains([char]0)) { throw 'Invalid Setup registry string' }
      }
      { $_ -cin @('Binary', 'None') } {
        if ($value -isnot [array]) { throw 'Invalid Setup registry bytes' }
        foreach ($byte in $value) {
          if (($byte -isnot [int] -and $byte -isnot [long]) -or $byte -lt 0 -or $byte -gt 255) { throw 'Invalid Setup registry byte' }
        }
      }
      'MultiString' {
        if ($value -isnot [array]) { throw 'Invalid Setup registry string list' }
        foreach ($part in $value) {
          if ($part -isnot [string] -or $part.Contains([char]0)) { throw 'Invalid Setup registry string list entry' }
        }
      }
      'DWord' {
        if (($value -isnot [int] -and $value -isnot [long]) -or $value -lt [int]::MinValue -or $value -gt [int]::MaxValue) { throw 'Invalid Setup registry DWord' }
      }
      'QWord' {
        if ($value -isnot [int] -and $value -isnot [long]) { throw 'Invalid Setup registry QWord' }
      }
      default { throw 'Invalid Setup registry value kind' }
    }
  }
}

function Confirm-Link([string]$file, [string]$mode) {
  $full = [IO.Path]::GetFullPath($file)
  $roots = if ($mode -eq 'all') { @('CommonDesktopDirectory','CommonPrograms') } else { @('DesktopDirectory','Programs') }
  $accepted = $false
  foreach ($id in $roots) {
    $rootDir = [Environment]::GetFolderPath($id)
    if ($rootDir -and $full.StartsWith($rootDir + '\', [StringComparison]::OrdinalIgnoreCase)) { $accepted = $true }
  }
  if (-not $accepted -or [IO.Path]::GetExtension($full) -ine '.lnk') { throw 'Unrecognized Setup shortcut location' }
  for ($current = $full; $current; $current = [IO.Path]::GetDirectoryName($current)) {
    try { $attributes = [IO.File]::GetAttributes($current) }
    catch [IO.FileNotFoundException], [IO.DirectoryNotFoundException] { continue }
    if ($attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Setup shortcut may not traverse a junction or symlink' }
  }
  return $full
}

# Optional (Desktop) shortcuts are best-effort: a redirected/linked Desktop path is skipped,
# never read, created, changed or deleted, and the reason is logged. The safety check itself is unchanged.
function Write-ShortcutLog([string]$message) {
  try {
    [void][IO.Directory]::CreateDirectory($StateRoot)
    $logFile = Join-Path $StateRoot 'setup-shortcut-log.txt'
    if ([IO.File]::Exists($logFile) -and ([IO.File]::GetAttributes($logFile) -band [IO.FileAttributes]::ReparsePoint)) { return }
    [IO.File]::AppendAllText($logFile, ('{0:o} {1}{2}' -f [DateTime]::UtcNow, $message, "`r`n"), $utf8)
  } catch { }
  [Console]::Error.WriteLine($message)
}

function Confirm-OptionalLink([string]$file, [string]$mode) {
  try { return Confirm-Link $file $mode }
  catch {
    # Only the linked-path condition is skippable; any other rejection (e.g. a tampered location) still fails closed.
    if ($_.Exception.Message -ne 'Setup shortcut may not traverse a junction or symlink') { throw }
    Write-ShortcutLog ('Skipped optional Desktop shortcut "{0}": {1}' -f $file, $_.Exception.Message)
    return $null
  }
}

function Confirm-FileSnapshot($snapshot) {
  if ($null -eq $snapshot) { return }
  if ($snapshot -isnot [string] -or $snapshot.Length -gt 1398104 -or
      [Convert]::FromBase64String($snapshot).Length -gt 1MB) { throw 'Invalid Setup file snapshot' }
}

function Confirm-RecoveryMetadata($state) {
  if ($state.installMode -cnotin @('CurrentUser', 'all') -or $state.oldExists -isnot [bool] -or $state.links -isnot [array]) {
    throw 'Invalid Setup recovery metadata'
  }
  if ($state.phase -eq 'staging') {
    if ($state.oldExists -or $state.links.Count -ne 0 -or $null -ne $state.pending -or
        $null -ne $state.installMeta -or $null -ne $state.uninstallMeta) { throw 'Unexpected metadata in a staging journal' }
    return
  }
  Confirm-RegistrySnapshot $state.installMeta
  Confirm-RegistrySnapshot $state.uninstallMeta
  if ($state.links.Count -gt 4) { throw 'Too many Setup shortcut snapshots' }
  foreach ($link in $state.links) {
    if ($link -isnot [pscustomobject] -or $link.path -isnot [string] -or -not $link.PSObject.Properties['snapshot']) {
      throw 'Invalid Setup shortcut snapshot'
    }
    if ($link.PSObject.Properties['optional'] -and $link.optional -eq $true) { [void](Confirm-OptionalLink $link.path $state.installMode) }
    else { [void](Confirm-Link $link.path $state.installMode) }
    Confirm-FileSnapshot $link.snapshot
  }
  if (-not $state.PSObject.Properties['pending']) { throw 'Missing Setup activation snapshot' }
  Confirm-FileSnapshot $state.pending
}

function Read-FileSnapshot([string]$file) {
  if (-not [IO.File]::Exists($file)) { return $null }
  if ((Get-Item -LiteralPath $file -Force).Length -gt 1048576) { throw 'Setup metadata file is too large' }
  return [Convert]::ToBase64String([IO.File]::ReadAllBytes($file))
}

function Restore-FileSnapshot([string]$file, $snapshot) {
  if ($null -eq $snapshot) { [IO.File]::Delete($file); return }
  [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($file))
  Write-Durable $file ([Convert]::FromBase64String($snapshot))
}

function Remove-Stage([string]$folder) {
  if (-not [IO.Directory]::Exists($folder)) { return }
  $directories = [Collections.Generic.List[string]]::new()
  $files = [Collections.Generic.List[string]]::new()
  $directories.Add($folder)
  for ($i = 0; $i -lt $directories.Count; $i++) {
    if ([IO.File]::GetAttributes($directories[$i]) -band [IO.FileAttributes]::ReparsePoint) {
      throw 'Setup will not remove a linked directory'
    }
    foreach ($entry in Get-ChildItem -LiteralPath $directories[$i] -Force) {
      if ($entry.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Setup will not remove a linked program tree' }
      if ($entry.PSIsContainer) { $directories.Add($entry.FullName) }
      else { $files.Add($entry.FullName) }
    }
  }
  foreach ($file in $files) {
    [IO.File]::SetAttributes($file, [IO.FileAttributes]::Normal)
    [IO.File]::Delete($file)
  }
  for ($i = $directories.Count - 1; $i -ge 0; $i--) { [IO.Directory]::Delete($directories[$i], $false) }
}

function Confirm-AppClosed {
  $running = [Diagnostics.Process]::GetProcessesByName([IO.Path]::GetFileNameWithoutExtension($Executable))
  if ($running.Count) { throw 'Close the running application before replacing its program files' }
}

function Finish-Cleanup($state) {
  Remove-Stage $state.stage
  if ([IO.Directory]::Exists($state.backup)) {
    $allowed = Get-Payload $state.target $state.sha256 $state.uninstallerSha256
    Confirm-ProgramTree $state.backup $allowed
    Remove-Stage $state.backup
  }
  [IO.File]::Delete($journal)
}

function Rollback($state) {
  if ($state.phase -eq 'committed') { Finish-Cleanup $state; return }
  if ($state.phase -eq 'staging') {
    if ([IO.Directory]::Exists($state.backup)) { throw 'Staging journal conflicts with an unexpected backup' }
    Remove-Stage $state.stage
    [IO.File]::Delete($journal)
    return
  }
  if ($state.installMode -ne $InstallMode) { throw 'Restart Setup under the original installation mode' }
  if ([IO.Directory]::Exists($state.backup)) {
    if ([IO.Directory]::Exists($state.target)) {
      if ([IO.Directory]::Exists($state.stage)) { throw 'Ambiguous interrupted cutover' }
      [void](Get-Payload $state.target $state.sha256 $state.uninstallerSha256)
      [IO.Directory]::Move($state.target, $state.stage)
    }
    [IO.Directory]::Move($state.backup, $state.target)
  } elseif (-not $state.oldExists -and [IO.Directory]::Exists($state.target)) {
    if ([IO.Directory]::Exists($state.stage)) { throw 'Ambiguous fresh install rollback' }
    [void](Get-Payload $state.target $state.sha256 $state.uninstallerSha256)
    [IO.Directory]::Move($state.target, $state.stage)
  } elseif ($state.oldExists -and -not [IO.Directory]::Exists($state.target)) {
    throw 'Both active and previous program directories are missing'
  }
  $base = Registry-Base $state.installMode
  try {
    Restore-Registry $base $InstallKey $state.installMeta
    Restore-Registry $base $UninstallKey $state.uninstallMeta
  } finally { $base.Dispose() }
  foreach ($link in $state.links) {
    if ($link.PSObject.Properties['optional'] -and $link.optional -eq $true) { $safeLink = Confirm-OptionalLink $link.path $state.installMode }
    else { $safeLink = Confirm-Link $link.path $state.installMode }
    if ($safeLink) { Restore-FileSnapshot $safeLink $link.snapshot }
  }
  Restore-FileSnapshot $pending $state.pending
  Remove-Stage $state.stage
  [IO.File]::Delete($journal)
}

$setupMutex = $null
try {
  $setupMutex = [Threading.Mutex]::OpenExisting('Global\HAK_LuongOffline_Setup_Mutex')
  $state = Read-SetupJournal
  if ($state) {
    Confirm-Paths $state
    Confirm-RecoveryMetadata $state
  }
  if ($Action -eq 'Recover') {
    if ($state) { Rollback $state }
    exit 0
  }
  # NSIS may supply a short Windows path (for example under TEMP). Compare
  # equivalent spellings consistently across the journal and each phase.
  $Target = Safe-DirectoryPath $Target
  $Stage = Safe-DirectoryPath $Stage
  $hash = (Get-Content -LiteralPath (Join-Path $PSScriptRoot 'hak-setup-payload.sha256') -Raw).Trim()
  $uninstallerHash = (Get-Content -LiteralPath (Join-Path $PSScriptRoot 'hak-uninstaller.sha256') -Raw).Trim()
  if ($Action -eq 'Prepare') {
    if ($state) { throw 'An unfinished Setup transaction must be recovered first' }
    $state = [pscustomobject]@{ version = 1; phase = 'staging'; target = $Target; stage = $Stage; backup = $Stage + '.old'; sha256 = $hash; uninstallerSha256 = $uninstallerHash;
      installMode = $InstallMode; oldExists = $false; installMeta = $null; uninstallMeta = $null; links = @(); pending = $null }
    Confirm-Paths $state
    if ([IO.Directory]::Exists($state.stage) -or [IO.Directory]::Exists($state.backup)) { throw 'Setup staging location already exists' }
    [void][IO.Directory]::CreateDirectory($stateDir)
    Save-Journal $state
    [void][IO.Directory]::CreateDirectory($state.stage)
    exit 0
  }
  if (-not $state -or $state.target -ine $Target -or $state.stage -ine $Stage -or $state.sha256 -cne $hash -or $state.uninstallerSha256 -cne $uninstallerHash) {
    throw 'Setup journal does not match the staged payload'
  }
  if ($Action -eq 'Verify') {
    if ($state.phase -ne 'staging') { throw 'Setup is not staging' }
    $allowed = Get-Payload $state.stage $hash $uninstallerHash -VerifyFiles
    Confirm-ProgramTree $state.stage $allowed
  }
  if ($Action -eq 'Activate') {
    if ($state.phase -ne 'staging') { throw 'Setup is not staging' }
    $allowed = Get-Payload $state.stage $hash $uninstallerHash -VerifyFiles
    $state.oldExists = [IO.Directory]::Exists($state.target)
    if ($state.oldExists) { Confirm-ProgramTree $state.target $allowed }
    $base = Registry-Base $state.installMode
    try {
      $state.installMeta = Registry-Snapshot $base $InstallKey
      $state.uninstallMeta = Registry-Snapshot $base $UninstallKey
    } finally { $base.Dispose() }
    $state.links = @(
      @($OldStart, $NewStart) | Where-Object { $_ -and $_ -ne '-' } | Sort-Object -Unique | ForEach-Object {
        $link = Confirm-Link $_ $state.installMode
        @{ path = $link; snapshot = Read-FileSnapshot $link }
      }
      @($OldDesktop, $NewDesktop) | Where-Object { $_ -and $_ -ne '-' } | Sort-Object -Unique | ForEach-Object {
        $link = Confirm-OptionalLink $_ $state.installMode
        if ($link) { @{ path = $link; snapshot = Read-FileSnapshot $link; optional = $true } }
      }
    )
    $state.pending = Read-FileSnapshot $pending
    $handles = [Collections.Generic.List[IO.FileStream]]::new()
    $targetHandle = $null
    try {
      $roots = @($state.target, $null)
      foreach ($value in $state.installMeta.values) {
        if ($value.name -eq 'InstallLocation') { $roots[1] = [string]$value.value }
      }
      foreach ($safeRoot in ($roots | Where-Object { $_ } | ForEach-Object { Safe-DirectoryPath $_ } | Sort-Object -Unique)) {
        $program = Join-Path $safeRoot $Executable
        if ([IO.File]::Exists($program)) {
          if ([IO.File]::GetAttributes($program) -band [IO.FileAttributes]::ReparsePoint) { throw 'Setup will not open a linked executable' }
          # Check the sharing mode while storing the journal. Windows refuses
          # to rename the parent directory while any descendant handle is open.
          $handle = [IO.FileStream]::new($program, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::Delete)
          if ($safeRoot -ieq $state.target) { $targetHandle = $handle }
          else { $handles.Add($handle) }
        }
      }
      Confirm-AppClosed
      $state.phase = 'activating'
      Save-Journal $state
      if ($targetHandle) { $targetHandle.Dispose(); $targetHandle = $null }
      # The Setup mutex still blocks the new app. Also scan for the old stable
      # app on both sides of the rename and let any sharing error fail closed.
      Confirm-AppClosed
      if ($state.oldExists) { [IO.Directory]::Move($state.target, $state.backup) }
      [IO.Directory]::Move($state.stage, $state.target)
      Confirm-AppClosed
      if ($Enrollment -ne 'none') { Write-Durable $pending ($utf8.GetBytes($Enrollment)) }
    } finally {
      if ($targetHandle) { $targetHandle.Dispose() }
      foreach ($handle in $handles) { $handle.Dispose() }
    }
  }
  if ($Action -eq 'Commit') {
    if ($state.phase -ne 'activating') { throw 'Setup is not in cutover' }
    [void](Get-Payload $state.target $hash $uninstallerHash -VerifyFiles)
    $base = Registry-Base $state.installMode
    try {
      $meta = $base.OpenSubKey($InstallKey)
      $removeMeta = $base.OpenSubKey($UninstallKey)
      try {
        $registeredTarget = if ($meta) { $meta.GetValue('InstallLocation') }
        if (-not $registeredTarget -or -not $removeMeta -or (Safe-DirectoryPath $registeredTarget) -ine $Target -or
            $removeMeta.GetValue('DisplayVersion') -ne $ExpectedVersion) { throw 'Setup metadata readback failed' }
        $meta.Flush()
        $removeMeta.Flush()
      } finally {
        if ($meta) { $meta.Dispose() }
        if ($removeMeta) { $removeMeta.Dispose() }
      }
    } finally { $base.Dispose() }
    $state.phase = 'committed'
    Save-Journal $state
    try { Finish-Cleanup $state }
    catch { [Console]::Error.WriteLine('Setup committed; cleanup will retry: ' + $_.Exception.Message) }
  }
  exit 0
} catch {
  [Console]::Error.WriteLine($_.Exception.Message)
  exit 1
} finally {
  if ($setupMutex) { $setupMutex.Dispose() }
}
