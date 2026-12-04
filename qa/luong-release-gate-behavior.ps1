param([Parameter(Mandatory)] [string] $Workflow)
$ErrorActionPreference = 'Stop'
$script:WorkflowLines = Get-Content -LiteralPath $Workflow
$script:CandidateSha = '0ab16310d462b27a77922ce8a3a31251ef3d5db9'
$script:ArtifactName = 'HAK-LUONG-V10.4-Windows-Setup-851'

function Read-WorkflowStep([string] $Name) {
    $start = [Array]::IndexOf($script:WorkflowLines, "      - name: $Name")
    if ($start -lt 0) { throw "Missing workflow step: $Name" }
    $body = @()
    $reading = $false
    for ($i = $start + 1; $i -lt $script:WorkflowLines.Count; $i++) {
        $line = $script:WorkflowLines[$i]
        if ($line -eq '        run: |') {
            $reading = $true
            continue
        }
        if ($line -match '^( {6}- |[^ ])') { break }
        if ($reading) {
            if ($line -and -not $line.StartsWith('          ')) { break }
            $body += if ($line) { $line.Substring(10) } else { '' }
        }
    }
    if (-not $body.Count) { throw "Step has no PowerShell body: $Name" }
    [scriptblock]::Create(($body -join [Environment]::NewLine))
}
$resolve = Read-WorkflowStep 'Resolve the approved Windows acceptance artifact on main'
$publish = Read-WorkflowStep 'Publish tested versioned Windows release'

# Local mocks intercept all git and gh commands. Even the positive case cannot make network calls.
function git {
    if (($args -join ' ') -notmatch '^rev-parse --verify refs/tags/v2\.1\.43$') {
        throw "Unexpected git invocation: $args"
    }
    $global:LASTEXITCODE = if ($script:ExistingTag) { 0 } else { 1 }
}
function gh {
    $global:LASTEXITCODE = 0
    $call = $args -join ' '
    $runPath = "repos/$env:GITHUB_REPOSITORY/actions/runs/$env:APPROVED_RUN"
    if ($call -eq "api $runPath") {
        $script:ApiReads++
        if ($script:FailRunRead) { $global:LASTEXITCODE = 1 }
        return ($script:Run | ConvertTo-Json -Depth 5 -Compress)
    }
    if ($call -eq "api --method GET $runPath/artifacts -f name=$script:ArtifactName") {
        $script:ApiReads++
        if ($script:FailArtifactRead) { $global:LASTEXITCODE = 1 }
        return (@{artifacts = @($script:Artifacts)} | ConvertTo-Json -Depth 5 -Compress)
    }
    if ($call -eq "release view v2.1.43 --repo $env:GITHUB_REPOSITORY") {
        $global:LASTEXITCODE = if ($script:ExistingRelease) { 0 } else { 1 }
        return
    }
    if ($args[0] -eq 'release' -and $args[1] -eq 'create') {
        $script:ReleaseWrites++
        $script:ReleaseArgs = @($args)
        return
    }
    throw "Unexpected gh invocation: $call"
}

function New-Case {
    $script:Run = @{
        head_sha = $script:CandidateSha
        head_branch = 'main'
        event = 'workflow_dispatch'
        head_repository = @{full_name = $env:GITHUB_REPOSITORY}
        path = '.github/workflows/luong-hak-v10-4-setup.yml'
        conclusion = 'success'
        run_number = 851
    }
    $script:Artifacts = @(@{id=9876; name=$script:ArtifactName; expired=$false})
    $script:ApiReads = 0
    $script:ReleaseWrites = 0
    $script:ReleaseArgs = @()
    $script:FailRunRead = $false
    $script:FailArtifactRead = $false
    $script:ExistingTag = $false
    $script:ExistingRelease = $false
    foreach ($path in @($env:GITHUB_OUTPUT, 'release/SHA256SUMS.txt', 'release/BUILD_INFO.json', 'release/RELEASE_NOTES.md')) {
        Remove-Item -LiteralPath $path -Force -ErrorAction SilentlyContinue
    }
}

function Expect-Block([string] $Name, [scriptblock] $Step, [string] $Message, [int] $Reads = 0) {
    $observed = $null
    try { & $Step } catch { $observed = $_.Exception.Message }
    if ($observed -cne $Message) { throw "Unexpected outcome for ${Name}: $observed" }
    if ($script:ApiReads -ne $Reads -or $script:ReleaseWrites -ne 0 -or
        (Test-Path -LiteralPath $env:GITHUB_OUTPUT) -or
        (Test-Path -LiteralPath 'release/BUILD_INFO.json')) {
        throw "Unexpected side effects for $Name"
    }
    Write-Host "PASS $Name"
    $script:Checks++
}

$env:GITHUB_SHA = $script:CandidateSha
$env:GITHUB_REPOSITORY = 'saoluucvhak-pixel/HAK_LUONG_OFFLINE'
$env:APPROVED_RUN = '4567'
$env:APPROVED_ARTIFACT = '9876'
$root = Join-Path $env:RUNNER_TEMP "luong-tc69-$([guid]::NewGuid().ToString('N'))"
New-Item -ItemType Directory -Path $root | Out-Null
Push-Location $root
$script:Checks = 0
try {
    $env:GITHUB_OUTPUT = Join-Path $root 'output.txt'
    New-Item -ItemType Directory -Path 'release', 'docs/releases', 'LuongHAK_Offline' -Force | Out-Null
    '{"version":"2.1.43"}' | Set-Content -LiteralPath 'LuongHAK_Offline/package.json'
    'Synthetic release notes used only in the QA fixture' | Set-Content -LiteralPath 'docs/releases/v2.1.43.md'
    $setup = 'release/TinhLuongHAK-V10.4-Setup-2.1.43.exe'
    'Synthetic installer bytes. This is not a runnable executable.' | Set-Content -LiteralPath $setup
    $approvedHash = (Get-FileHash -LiteralPath $setup -Algorithm SHA256).Hash.ToLowerInvariant()
    $badRun = 'The approved run must be a successful verification of the exact SHA on main'
    $badArtifact = 'The approved installer artifact is missing or expired'
    $badHash = 'Release installer does not match the SHA-256 verified by Windows acceptance'

    foreach ($conclusion in @('cancelled', 'timed_out', 'failure', $null)) {
        New-Case
        $script:Run.conclusion = $conclusion
        $label = if ($conclusion) { $conclusion } else { 'in progress' }
        Expect-Block "verification run $label" $resolve $badRun 1
    }
    New-Case
    $script:Run.head_sha = 'f' * 40
    Expect-Block 'verification SHA mismatch' $resolve $badRun 1
    New-Case
    $script:Run.head_branch = 'qa'
    Expect-Block 'verification branch mismatch' $resolve $badRun 1
    New-Case
    $script:Run.event = 'pull_request'
    Expect-Block 'pull-request merge ref' $resolve $badRun 1
    New-Case
    $script:Run.head_repository.full_name = 'fixture-fork/HAK_LUONG_OFFLINE'
    Expect-Block 'fork head repository' $resolve $badRun 1
    New-Case
    $script:Run.path = '.github/workflows/other-workflow.yml'
    Expect-Block 'verification workflow mismatch' $resolve $badRun 1
    New-Case
    $script:FailRunRead = $true
    Expect-Block 'verification metadata read error' $resolve $badRun 1
    New-Case
    $script:Artifacts = @()
    Expect-Block 'artifact missing' $resolve $badArtifact 2
    New-Case
    $script:Artifacts[0].expired = $true
    Expect-Block 'artifact expired' $resolve $badArtifact 2
    New-Case
    $script:Artifacts[0].name = 'Other-Action-Artifact'
    Expect-Block 'artifact name mismatch' $resolve $badArtifact 2
    New-Case
    $script:Artifacts += @{id=9877; name=$script:ArtifactName; expired=$false}
    Expect-Block 'artifact ambiguous' $resolve $badArtifact 2
    New-Case
    $script:FailArtifactRead = $true
    Expect-Block 'artifact metadata read error' $resolve $badArtifact 2

    New-Case
    $env:TESTED_SETUP_SHA256 = 'f' * 64
    Expect-Block 'installer SHA-256 mismatch' $publish $badHash
    New-Case
    $env:TESTED_SETUP_SHA256 = 'invalid'
    Expect-Block 'installer SHA-256 malformed' $publish $badHash
    New-Case
    $env:TESTED_SETUP_SHA256 = $approvedHash
    Rename-Item -LiteralPath $setup -NewName 'hidden.bin'
    Expect-Block 'installer file missing' $publish 'Expected exactly one Windows installer'
    Rename-Item -LiteralPath 'release/hidden.bin' -NewName (Split-Path -Leaf $setup)
    New-Case
    $script:ExistingTag = $true
    Expect-Block 'version tag already exists' $publish 'Tag v2.1.43 already exists. Increase app version, do not overwrite it.'
    New-Case
    $script:ExistingRelease = $true
    Expect-Block 'release already exists' $publish 'Release v2.1.43 already exists. Do not overwrite it.'

    New-Case
    & $resolve
    if ((Get-Content -LiteralPath $env:GITHUB_OUTPUT) -cne 'artifact-id=9876' -or
        $script:ApiReads -ne 2 -or $script:ReleaseWrites -ne 0) {
        throw 'Approved verification did not select the exact expected artifact'
    }
    & $publish
    $build = Get-Content -LiteralPath 'release/BUILD_INFO.json' -Raw | ConvertFrom-Json
    if ($script:ReleaseWrites -ne 1 -or $script:ReleaseArgs[2] -cne 'v2.1.43' -or
        $build.commit -cne $script:CandidateSha -or $build.sha256 -cne $approvedHash -or
        $build.run -cne '4567' -or $build.artifact -cne '9876' -or
        (Get-Content -LiteralPath 'release/SHA256SUMS.txt') -cne "$approvedHash  $(Split-Path -Leaf $setup)" -or
        (Get-Content -LiteralPath 'release/RELEASE_NOTES.md' -Raw) -notmatch '/actions/runs/4567') {
        throw 'Approved publication fixture did not preserve EXE digest or acceptance provenance'
    }
    Write-Host 'PASS approved fixture reaches the local release-command stub only; no actual publication'
    $script:Checks++
    Write-Host "TC-69: $script:Checks checks passed for $script:CandidateSha"
}
finally {
    Pop-Location
    Remove-Item -LiteralPath $root -Recurse -Force
}
