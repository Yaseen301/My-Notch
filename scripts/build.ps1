<#
.SYNOPSIS
    Builds My Notch from source and optionally creates the one-click Windows Setup installer.
.EXAMPLE
    .\scripts\build.ps1
    .\scripts\build.ps1 -BuildInstaller
#>
param(
    [switch]$BuildInstaller,
    [string]$ElectronDist = "",
    [string]$OutDir = "$PSScriptRoot\..\dist"
)

$ErrorActionPreference = 'Stop'
$Root = Resolve-Path "$PSScriptRoot\.."
$Src = Join-Path $Root "src"
$Native = Join-Path $Root "native"
$Stage = Join-Path $OutDir "My-Notch-Portable"

Write-Host "==> Checking dependencies..." -ForegroundColor Cyan
if (-not (Test-Path (Join-Path $Root "node_modules"))) {
    Push-Location $Root
    npm install
    Pop-Location
}

Write-Host "==> Generating Lucide icon bundle..." -ForegroundColor Cyan
node (Join-Path $Root "scripts\build-icons.js")

if (Test-Path (Join-Path $Root "node_modules\adhan\lib\bundles\adhan.umd.min.js")) {
    Copy-Item (Join-Path $Root "node_modules\adhan\lib\bundles\adhan.umd.min.js") (Join-Path $Src "adhan.js") -Force
    Copy-Item (Join-Path $Root "node_modules\adhan\LICENSE") (Join-Path $Src "adhan.LICENSE") -Force
}
if (Test-Path (Join-Path $Root "node_modules\lucide-static\LICENSE")) {
    Copy-Item (Join-Path $Root "node_modules\lucide-static\LICENSE") (Join-Path $Src "lucide.LICENSE") -Force
}

Write-Host "==> Preparing Electron runtime..." -ForegroundColor Cyan
if (-not $ElectronDist) {
    $ElectronDist = Join-Path $Root "node_modules\electron\dist"
}
if (-not (Test-Path $ElectronDist)) {
    throw "Electron dist directory not found at $ElectronDist. Run 'npm install' first."
}

New-Item -ItemType Directory -Force -Path $Stage | Out-Null
Copy-Item "$ElectronDist\*" $Stage -Recurse -Force
if (Test-Path (Join-Path $Stage "electron.exe")) {
    Move-Item (Join-Path $Stage "electron.exe") (Join-Path $Stage "Notch.exe") -Force
}
if (Test-Path (Join-Path $Stage "resources\default_app.asar")) {
    Remove-Item (Join-Path $Stage "resources\default_app.asar") -Force
}

$AppTarget = Join-Path $Stage "resources\app"
New-Item -ItemType Directory -Force -Path $AppTarget | Out-Null
Copy-Item "$Src\*" $AppTarget -Recurse -Force
Copy-Item (Join-Path $Root "Quick Start.txt") $Stage -Force

Write-Host "==> Portable build ready at: $Stage" -ForegroundColor Green

if ($BuildInstaller) {
    $Iscc = @(
        "$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe",
        "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe",
        "$env:ProgramFiles\Inno Setup 6\ISCC.exe"
    ) | Where-Object { Test-Path $_ } | Select-Object -First 1

    if (-not $Iscc) {
        throw "Inno Setup 6 (ISCC.exe) not found. Install via: winget install JRSoftware.InnoSetup"
    }

    Write-Host "==> Compiling My-Notch-Setup.exe..." -ForegroundColor Cyan
    & $Iscc "/DSourceDir=$Stage" "/DOutputDir=$OutDir" (Join-Path $Root "installer\MyNotch.iss")
    if ($LASTEXITCODE -ne 0) { throw "ISCC failed with exit code $LASTEXITCODE" }
    Write-Host "==> Installer ready at: $(Join-Path $OutDir 'My-Notch-Setup.exe')" -ForegroundColor Green
}
