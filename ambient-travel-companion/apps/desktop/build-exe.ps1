$ErrorActionPreference = "Stop"

$root = Resolve-Path (Join-Path $PSScriptRoot "..\..")
Push-Location $root

Write-Host "Building production workspace artifacts (@atc/shared -> @atc/dashboard -> @atc/server)..."
npm run build --workspace=@atc/shared
if ($LASTEXITCODE -ne 0) { throw "Shared workspace build failed." }

npm run build --workspace=@atc/dashboard
if ($LASTEXITCODE -ne 0) { throw "Dashboard Vite build failed." }

npm run build --workspace=@atc/server
if ($LASTEXITCODE -ne 0) { throw "Server build failed." }

$csc = Get-ChildItem "C:\Windows\Microsoft.NET\Framework64" -Filter "csc.exe" -Recurse -ErrorAction SilentlyContinue |
    Sort-Object FullName -Descending |
    Select-Object -First 1 -ExpandProperty FullName

if (-not $csc) {
    $csc = Get-ChildItem "C:\Windows\Microsoft.NET\Framework" -Filter "csc.exe" -Recurse -ErrorAction SilentlyContinue |
        Sort-Object FullName -Descending |
        Select-Object -First 1 -ExpandProperty FullName
}

if (-not $csc) {
    throw "Microsoft .NET C# compiler (csc.exe) not found on this machine."
}

$src = Join-Path $PSScriptRoot "Program.cs"
$atcRootExe = Join-Path $root "ATC.exe"
$atcDesktopExe = Join-Path $PSScriptRoot "ATC.exe"
$legacyRootExe = Join-Path $root "AmbientTravelCompanion.exe"
$legacyDesktopExe = Join-Path $PSScriptRoot "AmbientTravelCompanion.exe"

Write-Host "Compiling native Windows executable: $atcRootExe"
& $csc /nologo /target:winexe /optimize+ `
    /reference:System.Windows.Forms.dll `
    /reference:System.Drawing.dll `
    /reference:System.Net.Http.dll `
    /out:$atcRootExe $src
if ($LASTEXITCODE -ne 0) { throw "csc.exe compilation failed." }

Copy-Item $atcRootExe $atcDesktopExe -Force
Copy-Item $atcRootExe $legacyRootExe -Force
Copy-Item $atcRootExe $legacyDesktopExe -Force

# Optional Authenticode signing when ATC_CERT_THUMBPRINT is provided in the environment
if ($env:ATC_CERT_THUMBPRINT) {
    $cert = Get-ChildItem Cert:\CurrentUser\My\$($env:ATC_CERT_THUMBPRINT) -ErrorAction SilentlyContinue
    if (-not $cert) {
        $cert = Get-ChildItem Cert:\LocalMachine\My\$($env:ATC_CERT_THUMBPRINT) -ErrorAction SilentlyContinue
    }
    if ($cert) {
        Write-Host "Signing executables with certificate $($cert.Thumbprint)..."
        Set-AuthenticodeSignature -FilePath $atcRootExe -Certificate $cert | Out-Null
        Set-AuthenticodeSignature -FilePath $atcDesktopExe -Certificate $cert | Out-Null
        Set-AuthenticodeSignature -FilePath $legacyRootExe -Certificate $cert | Out-Null
        Set-AuthenticodeSignature -FilePath $legacyDesktopExe -Certificate $cert | Out-Null
    }
}

Pop-Location
Write-Host "Build complete:"
Write-Host " - $atcRootExe"
Write-Host " - $legacyRootExe"
