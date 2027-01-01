param(
    [string]$WinMdDir = "$env:WINDIR\System32\WinMetadata"
)

$ErrorActionPreference = 'Stop'
$Root = Resolve-Path "$PSScriptRoot\.."
$Framework = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319"

$Refs = @(
    'System.Windows.Forms',
    'System.Drawing',
    'System.Web.Extensions',
    'System.Management',
    'System.Runtime',
    'System.Runtime.InteropServices.WindowsRuntime',
    'System.IO.Compression',
    'System.IO.Compression.FileSystem',
    'netstandard',
    'System.Threading.Tasks',
    'System.Runtime.InteropServices'
) | ForEach-Object { "/r:$Framework\$_.dll" }

$FoundationWinMd = Join-Path $WinMdDir "Windows.Foundation.FoundationContract.winmd"
$UniversalWinMd = Join-Path $WinMdDir "Windows.Foundation.UniversalApiContract.winmd"
if (-not (Test-Path $FoundationWinMd) -or -not (Test-Path $UniversalWinMd)) {
    throw "Windows SDK WinMD contracts not found in $WinMdDir. Pass -WinMdDir pointing to Microsoft.Windows.SDK.Contracts ref\netstandard2.0."
}

$Refs += @("/r:$FoundationWinMd", "/r:$UniversalWinMd")
& "$Framework\csc.exe" /nologo /optimize "/out:$Root\src\Windows.exe" @Refs "$Root\native\Windows.cs"
if ($LASTEXITCODE -ne 0) { throw "Failed to compile native Windows helper." }
Write-Host "Compiled src/Windows.exe successfully." -ForegroundColor Green
