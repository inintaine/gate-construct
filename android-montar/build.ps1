param(
    [Parameter(Mandatory = $true)]
    [string]$KeystorePath,
    [Parameter(Mandatory = $true)]
    [string]$PasswordFile,
    [string]$KeyAlias = 'gateconstruct',
    [string]$SdkRoot = (Join-Path $env:LOCALAPPDATA 'Android\Sdk')
)

$ErrorActionPreference = 'Stop'
$androidRoot = $PSScriptRoot
$sourceRoot = Join-Path $androidRoot 'app\src\main'
$platformJar = Join-Path $SdkRoot 'platforms\android-35\android.jar'
$buildTools = Join-Path $SdkRoot 'build-tools\35.0.0'
$tempRoot = Join-Path $env:TEMP ('gate-construct-android-' + [guid]::NewGuid().ToString('N'))
$outputRoot = Join-Path $androidRoot 'output'
$resourceZip = Join-Path $tempRoot 'resources.zip'
$baseApk = Join-Path $tempRoot 'base.apk'
$alignedApk = Join-Path $tempRoot 'aligned.apk'
$classRoot = Join-Path $tempRoot 'classes'
$dexRoot = Join-Path $tempRoot 'dex'
$signedApk = Join-Path $outputRoot 'GateConstruct-MonTar.apk'
$releaseApk = Join-Path $androidRoot 'downloads\GateConstruct-MonTar-1.3.apk'

foreach ($requiredPath in @($KeystorePath, $PasswordFile, $platformJar)) {
    if (-not (Test-Path -LiteralPath $requiredPath -PathType Leaf)) {
        throw "Required file not found: $requiredPath"
    }
}
if (-not (Test-Path -LiteralPath $buildTools -PathType Container)) {
    throw "Android Build Tools 35.0.0 not found: $buildTools"
}

$aapt2 = Join-Path $buildTools 'aapt2.exe'
$d8 = Join-Path $buildTools 'd8.bat'
$zipalign = Join-Path $buildTools 'zipalign.exe'
$apksigner = Join-Path $buildTools 'apksigner.bat'
foreach ($toolPath in @($aapt2, $d8, $zipalign, $apksigner)) {
    if (-not (Test-Path -LiteralPath $toolPath -PathType Leaf)) {
        throw "Android build tool not found: $toolPath"
    }
}

function Invoke-CheckedTool {
    param([string]$Executable, [string[]]$Arguments)
    & $Executable @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "Tool failed with exit code $($LASTEXITCODE): $Executable"
    }
}

New-Item -ItemType Directory -Force -Path $tempRoot, $classRoot, $dexRoot, $outputRoot | Out-Null
try {
    Invoke-CheckedTool $aapt2 @('compile', '--dir', (Join-Path $sourceRoot 'res'), '-o', $resourceZip)
    Invoke-CheckedTool $aapt2 @('link', '-I', $platformJar, '--manifest', (Join-Path $sourceRoot 'AndroidManifest.xml'), '-A', (Join-Path $sourceRoot 'assets'), '--min-sdk-version', '26', '--target-sdk-version', '35', '-o', $baseApk, $resourceZip)

    $javaSources = @(Get-ChildItem -LiteralPath (Join-Path $sourceRoot 'java') -Filter '*.java' -File -Recurse | ForEach-Object FullName)
    if ($javaSources.Count -eq 0) {
        throw 'No Java sources were found.'
    }
    $compilerArgs = @('-m', 'jdk.compiler/com.sun.tools.javac.Main', '-source', '8', '-target', '8', '-Xlint:-options', '-classpath', $platformJar, '-d', $classRoot) + $javaSources
    Invoke-CheckedTool (Get-Command java).Source $compilerArgs

    $classFiles = @(Get-ChildItem -LiteralPath $classRoot -Filter '*.class' -File -Recurse | ForEach-Object FullName)
    if ($classFiles.Count -eq 0) {
        throw 'The Java compiler did not produce any class files.'
    }
    Invoke-CheckedTool $d8 (@('--min-api', '26', '--lib', $platformJar, '--output', $dexRoot) + $classFiles)

    Add-Type -AssemblyName System.IO.Compression
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $archive = [System.IO.Compression.ZipFile]::Open($baseApk, [System.IO.Compression.ZipArchiveMode]::Update)
    try {
        $dexFiles = @(Get-ChildItem -LiteralPath $dexRoot -Filter 'classes*.dex' -File | Sort-Object Name)
        if ($dexFiles.Count -eq 0) {
            throw 'D8 did not produce any DEX files.'
        }
        foreach ($dexFile in $dexFiles) {
            $entry = $archive.CreateEntry($dexFile.Name, [System.IO.Compression.CompressionLevel]::Optimal)
            $entryStream = $entry.Open()
            $fileStream = [System.IO.File]::OpenRead($dexFile.FullName)
            try {
                $fileStream.CopyTo($entryStream)
            }
            finally {
                $fileStream.Dispose()
                $entryStream.Dispose()
            }
        }
    }
    finally {
        $archive.Dispose()
    }

    Invoke-CheckedTool $zipalign @('-f', '-p', '4', $baseApk, $alignedApk)
    Invoke-CheckedTool $apksigner @('sign', '--ks', $KeystorePath, '--ks-key-alias', $KeyAlias, '--ks-pass', "file:$PasswordFile", '--v1-signing-enabled', 'true', '--v2-signing-enabled', 'true', '--v3-signing-enabled', 'true', '--v4-signing-enabled', 'false', '--out', $signedApk, $alignedApk)
    Invoke-CheckedTool $apksigner @('verify', '--verbose', '--print-certs', $signedApk)
    Invoke-CheckedTool $zipalign @('-c', '-p', '4', $signedApk)
    Invoke-CheckedTool $aapt2 @('dump', 'badging', $signedApk)

    Copy-Item -LiteralPath $signedApk -Destination $releaseApk -Force
    Write-Output "Built signed Android APK: $releaseApk"
}
finally {
    Remove-Item -LiteralPath $tempRoot -Recurse -Force -ErrorAction SilentlyContinue
}
