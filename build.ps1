[CmdletBinding()]
param([switch]$CheckOnly)
$ErrorActionPreference = 'Stop'
$appRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$srcRoot = Join-Path $appRoot 'src'
$binRoot = Join-Path $appRoot 'bin'
$vendorRoot = Join-Path $appRoot 'vendor\webview2'
$compiler = 'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (-not (Test-Path -LiteralPath $compiler -PathType Leaf)) { throw "C# compiler not found: $compiler" }
$sourceFiles = @(Get-ChildItem -LiteralPath $srcRoot -Filter '*.cs' -File | Sort-Object Name)
$references = @('System.dll','System.Core.dll','System.Drawing.dll','System.Windows.Forms.dll','System.Web.Extensions.dll','System.Runtime.Serialization.dll')
$webViewCore = Join-Path $vendorRoot 'lib\net462\Microsoft.Web.WebView2.Core.dll'
$webViewWinForms = Join-Path $vendorRoot 'lib\net462\Microsoft.Web.WebView2.WinForms.dll'
$webViewLoader = Join-Path $vendorRoot 'runtimes\win-x64\native\WebView2Loader.dll'
if ($CheckOnly) {
    if (-not (Test-Path $webViewCore) -or -not (Test-Path $webViewWinForms)) { throw 'Required WebView2 vendor DLL is missing for CheckOnly.' }
    $checkDll = Join-Path $appRoot 'WeReadReader.T0.Check.dll'
    try {
        $checkArgs = @('/nologo','/target:library','/platform:x64','/utf8output','/warnaserror+',"/reference:$webViewCore","/reference:$webViewWinForms")
        foreach ($reference in $references) { $checkArgs += "/reference:$reference" }
        $checkArgs += "/out:$checkDll"; foreach ($source in $sourceFiles) { $checkArgs += $source.FullName }
        & $compiler @checkArgs; if ($LASTEXITCODE -ne 0) { throw "CheckOnly compilation failed with exit code $LASTEXITCODE" }
    } finally { if (Test-Path $checkDll) { Remove-Item $checkDll -Force } }
    Write-Output 'CheckOnly compilation succeeded with zero errors and zero warnings.'; exit 0
}
$manifest = Join-Path $srcRoot 'AppManifest.manifest'; if (-not (Test-Path $manifest)) { throw "Manifest not found: $manifest" }
foreach ($vendorFile in @($webViewCore,$webViewWinForms,$webViewLoader)) { if (-not (Test-Path $vendorFile)) { throw "Required WebView2 vendor file is missing: $vendorFile" } }
New-Item -ItemType Directory -Path $binRoot -Force | Out-Null
$outputExe = Join-Path $binRoot 'WeReadReader.exe'
$buildArgs = @('/nologo','/target:winexe','/platform:x64','/utf8output','/warnaserror+',"/win32manifest:$manifest","/out:$outputExe","/reference:$webViewCore","/reference:$webViewWinForms")
foreach ($reference in $references) { $buildArgs += "/reference:$reference" }; foreach ($source in $sourceFiles) { $buildArgs += $source.FullName }
& $compiler @buildArgs; if ($LASTEXITCODE -ne 0) { throw "Full compilation failed with exit code $LASTEXITCODE" }
Copy-Item $webViewCore (Join-Path $binRoot 'Microsoft.Web.WebView2.Core.dll') -Force; Copy-Item $webViewWinForms (Join-Path $binRoot 'Microsoft.Web.WebView2.WinForms.dll') -Force; Copy-Item $webViewLoader (Join-Path $binRoot 'WebView2Loader.dll') -Force
$webSource = Join-Path $appRoot 'web'; $webDestination = Join-Path $binRoot 'web'; if (Test-Path $webDestination) { Remove-Item $webDestination -Recurse -Force }; Copy-Item $webSource $webDestination -Recurse -Force
Write-Output "Built $outputExe"
