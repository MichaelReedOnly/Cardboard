param([string]$Repository = 'C:\save\Cardboard')

$ErrorActionPreference = 'Stop'
$repositoryPath = (Resolve-Path -LiteralPath $Repository).Path
if (-not (Test-Path -LiteralPath (Join-Path $repositoryPath '.git')) -or
    -not (Test-Path -LiteralPath (Join-Path $repositoryPath 'cardboard-mcp/server.py') -PathType Leaf)) {
    throw 'Select the root of the existing Cardboard Git checkout.'
}

$handoffDirectory = Join-Path $repositoryPath 'docs/handoff'
$docsDirectory = Join-Path $repositoryPath 'docs'
foreach ($directory in @($docsDirectory, $handoffDirectory, (Join-Path $handoffDirectory 'assets'))) {
    if (Test-Path -LiteralPath $directory) {
        $item = Get-Item -LiteralPath $directory -Force
        if (-not $item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
            throw "Expected an ordinary directory at $directory."
        }
    }
}

$guidancePath = Join-Path $repositoryPath 'AGENTS.md'
$guidanceExists = (Test-Path -LiteralPath $guidancePath) -or
                  (Test-Path -LiteralPath (Join-Path $repositoryPath 'AGENTS.override.md'))
$paths = @(
    'docs/handoff/SESSION-HANDOFF.md'
    'docs/handoff/ARCHITECTURE.md'
    'docs/handoff/DEVELOPMENT-STATUS.md'
    'docs/handoff/AUTHENTICATION.md'
    'docs/handoff/CHAT-TRANSCRIPT.md'
    'docs/handoff/assets/INVENTORY.md'
)
if ($guidanceExists) {
    $paths += 'docs/handoff/AGENTS-GUIDANCE.md'
} else {
    $paths += 'AGENTS.md'
}

$copies = foreach ($path in $paths) {
    $sourcePath = $path
    if ($path -eq 'docs/handoff/AGENTS-GUIDANCE.md') { $sourcePath = 'AGENTS.md' }
    $source = Join-Path $PSScriptRoot $sourcePath
    $target = Join-Path $repositoryPath $path
    if (-not (Test-Path -LiteralPath $source -PathType Leaf)) { throw "Package file missing: $sourcePath" }
    if (Test-Path -LiteralPath $target) {
        if ((Test-Path -LiteralPath $target -PathType Leaf) -and
            ((Get-FileHash -LiteralPath $source).Hash -eq (Get-FileHash -LiteralPath $target).Hash)) {
            continue
        }
        throw "Existing file preserved. Review this destination before installing: $target"
    }
    @{ Source = $source; Target = $target }
}
foreach ($copy in $copies) {
    [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($copy.Target))
    [IO.File]::Copy($copy.Source, $copy.Target, $false)
    Write-Output $copy.Target
}
if ($guidanceExists) {
    Write-Output 'Existing agent instructions preserved. Review docs/handoff/AGENTS-GUIDANCE.md for suggested additions.'
}
