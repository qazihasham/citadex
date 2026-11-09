param(
    [ValidateSet('all', 'q6_k', 'q5_k')]
    [string]$Type = 'all'
)

$ErrorActionPreference = 'Stop'

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$sourceDir = Join-Path $repoRoot 'models/audio/VibeVoice-7B-src'
$weights = Join-Path $sourceDir 'model.safetensors.index.json'
$converter = 'C:/Citadex/runtimes/audio.cpp/v0.9.4/audiocpp_gguf.exe'
$modelSpec = Join-Path $repoRoot 'models/_tools/audio.cpp/model_specs/vibevoice.json'
$requiredFiles = @(
    $weights,
    (Join-Path $sourceDir 'config.json'),
    (Join-Path $sourceDir 'preprocessor_config.json'),
    (Join-Path $sourceDir 'tokenizer_config.json'),
    (Join-Path $sourceDir 'tokenizer.json'),
    (Join-Path $sourceDir 'vocab.json'),
    (Join-Path $sourceDir 'merges.txt'),
    $converter,
    $modelSpec
)

foreach ($file in $requiredFiles) {
    if (-not (Test-Path -LiteralPath $file -PathType Leaf)) {
        throw "Required file is missing: $file"
    }
}

$index = Get-Content -LiteralPath $weights -Raw | ConvertFrom-Json
$quantizedBackboneWeights = @(
    $index.weight_map.PSObject.Properties.Name | Where-Object {
        $_ -match '^model\.language_model\.layers\.\d+\.(mlp\.(down|gate|up)_proj|self_attn\.(k|o|q|v)_proj)\.weight$'
    }
)
if ($quantizedBackboneWeights.Count -eq 0) {
    throw 'No supported VibeVoice 7B backbone projection weights were found in the safetensors index.'
}

$variants = @(
    @{ Type = 'q6_k'; Folder = 'VibeVoice-7B-Q6_K-GGUF'; File = 'vibevoice-7b-q6_k.gguf' },
    @{ Type = 'q5_k'; Folder = 'VibeVoice-7B-Q5_K-GGUF'; File = 'vibevoice-7b-q5_k.gguf' }
)
if ($Type -ne 'all') {
    $variants = @($variants | Where-Object { $_.Type -eq $Type })
}

foreach ($variant in $variants) {
    $outputDir = Join-Path $repoRoot "models/audio/$($variant.Folder)"
    $output = Join-Path $outputDir $variant.File
    New-Item -ItemType Directory -Force -Path $outputDir | Out-Null

    $arguments = @(
        '--input', $weights,
        '--output', $output,
        '--type', 'q8_0',
        '--family', 'vibevoice',
        '--model-spec', $modelSpec,
        '--root', $sourceDir,
        '--overwrite'
    )
    foreach ($tensorName in $quantizedBackboneWeights) {
        $arguments += @('--keep-type', "$tensorName*=$($variant.Type)")
    }

    Write-Host "Building $($variant.Type): $output"
    & $converter @arguments
    if ($LASTEXITCODE -ne 0) {
        throw "audiocpp_gguf failed for $($variant.Type) with exit code $LASTEXITCODE"
    }
    $result = Get-Item -LiteralPath $output
    Write-Host ("Built {0} ({1:N0} bytes)" -f $output, $result.Length)
}
