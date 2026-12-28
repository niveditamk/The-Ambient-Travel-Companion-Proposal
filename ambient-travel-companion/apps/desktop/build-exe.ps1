param(
    [ValidateSet("customer", "admin", "all")]
    [string]$Mode = "all"
)

$ErrorActionPreference = "Stop"

$root = Resolve-Path (Join-Path $PSScriptRoot "..\..")
Push-Location $root

Write-Host "1/6 Building shared & workspace packages (@atc/shared -> @atc/db -> @atc/agents)..."
npm run build --workspace=@atc/shared
if ($LASTEXITCODE -ne 0) { throw "Shared workspace build failed." }

npm run build --workspace=@atc/db
if ($LASTEXITCODE -ne 0) { throw "Database package build failed." }

npm run build --workspace=@atc/agents
if ($LASTEXITCODE -ne 0) { throw "Agents package build failed." }

Write-Host "2/6 Building dual portal frontends (@atc/customer-portal / @atc/admin-portal)..."
if ($Mode -eq "customer" -or $Mode -eq "all") {
    npm run build --workspace=@atc/customer-portal
    if ($LASTEXITCODE -ne 0) { throw "Customer portal Vite build failed." }
}
if ($Mode -eq "admin" -or $Mode -eq "all") {
    npm run build --workspace=@atc/admin-portal
    if ($LASTEXITCODE -ne 0) { throw "Admin portal Vite build failed." }
}

Write-Host "3/6 Building backend server (@atc/server) + strict TypeScript checks..."
npm run build --workspace=@atc/server
if ($LASTEXITCODE -ne 0) { throw "Server build failed." }

npx tsc -p apps/server/tsconfig.json --noEmit
if ($LASTEXITCODE -ne 0) { throw "Strict server TypeScript check failed." }

Write-Host "4/6 Checking canonical Python ML service dependencies (apps/ml-service)..."
$mlVenvPy = Join-Path $root "apps\ml-service\.venv\Scripts\python.exe"
$pythonExe = if (Test-Path $mlVenvPy) { $mlVenvPy } else { (Get-Command python -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty Source) }
if ($pythonExe) {
    & $pythonExe -c "import fastapi, uvicorn, sklearn; print('Python ML runtime OK:', fastapi.__version__, sklearn.__version__)"
    if ($LASTEXITCODE -ne 0) {
        Write-Host "Installing apps/ml-service/requirements.txt into Python runtime..."
        & $pythonExe -m pip install -r (Join-Path $root "apps\ml-service\requirements.txt")
        if ($LASTEXITCODE -ne 0) { throw "Python ML dependency installation failed." }
    }
} else {
    Write-Warning "Python runtime not found on PATH or apps/ml-service/.venv; ML microservice must be installed separately."
}

Write-Host "5/6 Verifying packaged runtime assets..."
$requiredAssets = @(
    (Join-Path $root "apps\server\dist\index.js"),
    (Join-Path $root "packages\shared\dist\index.js"),
    (Join-Path $root "packages\db\dist\index.js"),
    (Join-Path $root "packages\agents\dist\index.js"),
    (Join-Path $root "apps\ml-service\main.py")
)
if ($Mode -eq "customer" -or $Mode -eq "all") {
    $requiredAssets += (Join-Path $root "apps\customer-portal\dist\index.html")
}
if ($Mode -eq "admin" -or $Mode -eq "all") {
    $requiredAssets += (Join-Path $root "apps\admin-portal\dist\index.html")
}
foreach ($asset in $requiredAssets) {
    if (-not (Test-Path $asset)) { throw "Required runtime asset missing: $asset" }
}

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
$builtTargets = @()
if ($Mode -eq "customer" -or $Mode -eq "all") {
    $custRootExe = Join-Path $root "ATC-Customer.exe"
    $custDesktopExe = Join-Path $PSScriptRoot "ATC-Customer.exe"
    Write-Host "6/6 Compiling Customer Portal Windows executable: $custRootExe"
    & $csc /nologo /target:winexe /optimize+ `
        /reference:System.Windows.Forms.dll `
        /reference:System.Drawing.dll `
        /reference:System.Net.Http.dll `
        /out:$custRootExe $src
    if ($LASTEXITCODE -ne 0) { throw "csc.exe compilation failed for ATC-Customer.exe." }
    Copy-Item $custRootExe $custDesktopExe -Force
    $builtTargets += @($custRootExe, $custDesktopExe)
}
if ($Mode -eq "admin" -or $Mode -eq "all") {
    $admRootExe = Join-Path $root "ATC-Admin.exe"
    $admDesktopExe = Join-Path $PSScriptRoot "ATC-Admin.exe"
    $atcRootExe = Join-Path $root "ATC.exe"
    $atcDesktopExe = Join-Path $PSScriptRoot "ATC.exe"
    Write-Host "6/6 Compiling Admin Portal Windows executable: $admRootExe"
    & $csc /nologo /target:winexe /optimize+ `
        /reference:System.Windows.Forms.dll `
        /reference:System.Drawing.dll `
        /reference:System.Net.Http.dll `
        /out:$admRootExe $src
    if ($LASTEXITCODE -ne 0) { throw "csc.exe compilation failed for ATC-Admin.exe." }
    Copy-Item $admRootExe $admDesktopExe -Force
    Copy-Item $admRootExe $atcRootExe -Force
    Copy-Item $admRootExe $atcDesktopExe -Force
    $builtTargets += @($admRootExe, $admDesktopExe, $atcRootExe, $atcDesktopExe)
}

# Authorized Authenticode signing (supports Cert store thumbprint OR PFX file path)
$signed = $false
if ($env:ATC_CERT_THUMBPRINT) {
    $cert = Get-ChildItem "Cert:\CurrentUser\My\$($env:ATC_CERT_THUMBPRINT)" -ErrorAction SilentlyContinue
    if (-not $cert) {
        $cert = Get-ChildItem "Cert:\LocalMachine\My\$($env:ATC_CERT_THUMBPRINT)" -ErrorAction SilentlyContinue
    }
    if ($cert) {
        Write-Host "Signing executables with store certificate $($cert.Thumbprint)..."
        foreach ($exe in $builtTargets) {
            Set-AuthenticodeSignature -FilePath $exe -Certificate $cert -TimestampServer "http://timestamp.digicert.com" | Out-Null
        }
        $signed = $true
    }
} elseif ($env:ATC_PFX_PATH -and (Test-Path $env:ATC_PFX_PATH)) {
    Write-Host "Signing executables with PFX certificate $env:ATC_PFX_PATH..."
    $pfxCert = if ($env:ATC_PFX_PASSWORD) {
        $secPwd = ConvertTo-SecureString $env:ATC_PFX_PASSWORD -AsPlainText -Force
        New-Object System.Security.Cryptography.X509Certificates.X509Certificate2($env:ATC_PFX_PATH, $secPwd)
    } else {
        New-Object System.Security.Cryptography.X509Certificates.X509Certificate2($env:ATC_PFX_PATH)
    }
    foreach ($exe in $builtTargets) {
        Set-AuthenticodeSignature -FilePath $exe -Certificate $pfxCert -TimestampServer "http://timestamp.digicert.com" | Out-Null
    }
    $signed = $true
}

$firstExe = $builtTargets[0]
$sigStatus = (Get-AuthenticodeSignature $firstExe).Status
if (-not $signed) {
    Write-Warning "No Authenticode certificate configured (ATC_CERT_THUMBPRINT / ATC_PFX_PATH). Signature status: $sigStatus."
}

Write-Host "7/7 Staging Windows deployment package inside release/..."
$releaseDir = Join-Path $root "release"
if (-not (Test-Path $releaseDir)) { New-Item -ItemType Directory -Path $releaseDir -Force | Out-Null }
foreach ($t in $builtTargets) {
    if ($t -like (Join-Path $root "*")) {
        Copy-Item $t (Join-Path $releaseDir (Split-Path -Leaf $t)) -Force
    }
}
$cmdLauncher = Join-Path $root "Launch-Ambient-Travel-Companion.cmd"
if (Test-Path $cmdLauncher) {
    Copy-Item $cmdLauncher (Join-Path $releaseDir "Launch-Ambient-Travel-Companion.cmd") -Force
}
$manifest = @{
    product = "Ambient Travel Companion Dual-Portal Suite"
    version = "0.2.0"
    modeBuilt = $Mode
    builtAt = (Get-Date).ToString("o")
    signatureStatus = "$sigStatus"
    executables = @("ATC-Customer.exe", "ATC-Admin.exe", "ATC.exe", "Launch-Ambient-Travel-Companion.cmd")
    requirements = @("Node.js 22 LTS", "Python 3.11 + apps/ml-service/.venv", "Optional: Ollama gemma2:9b-instruct-q4_0")
} | ConvertTo-Json -Depth 4
Set-Content -Path (Join-Path $releaseDir "release-manifest.json") -Value $manifest -Encoding UTF8
$winReadme = @"
# Ambient Travel Companion — Dual-Website Windows Deployment Package

## Quick Launch
- **ATC-Customer.exe**: Launches the Customer Travel Booking & Companion Website (`apps/customer-portal/dist`).
- **ATC-Admin.exe** (or **ATC.exe**): Launches the Admin & Operations Control Portal (`apps/admin-portal/dist`).
- Runtime database and logs persist under `%LOCALAPPDATA%\AmbientTravelCompanion\{data,logs}`.
"@
Set-Content -Path (Join-Path $releaseDir "README-WINDOWS.md") -Value $winReadme -Encoding UTF8

Pop-Location
Write-Host "Build complete (Mode=$Mode, Signature=$sigStatus):"
foreach ($t in $builtTargets) { Write-Host " - $t" }
Write-Host " - $releaseDir"
