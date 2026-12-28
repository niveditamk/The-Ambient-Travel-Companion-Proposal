param(
    [ValidateSet("customer", "admin", "all")]
    [string]$Mode = "all"
)

$ErrorActionPreference = "Stop"
$projRoot = Resolve-Path (Join-Path $PSScriptRoot "..\..")
$beDir = Join-Path $projRoot "ATC-Backend"
$custDir = Join-Path $projRoot "ATC-Customer-Website"
$adminDir = Join-Path $projRoot "ATC-Admin-Website"

Push-Location $beDir
Write-Host "1/5 Building ATC-Backend packages & Fastify server..."
npm run build
if ($LASTEXITCODE -ne 0) { throw "ATC-Backend build failed." }
Pop-Location

if ($Mode -eq "customer" -or $Mode -eq "all") {
    Push-Location $custDir
    Write-Host "2/5 Building ATC-Customer-Website..."
    npm run build
    if ($LASTEXITCODE -ne 0) { throw "ATC-Customer-Website build failed." }
    Pop-Location
}

if ($Mode -eq "admin" -or $Mode -eq "all") {
    Push-Location $adminDir
    Write-Host "3/5 Building ATC-Admin-Website..."
    npm run build
    if ($LASTEXITCODE -ne 0) { throw "ATC-Admin-Website build failed." }
    Pop-Location
}

$csc = Get-ChildItem "C:\Windows\Microsoft.NET\Framework64" -Filter "csc.exe" -Recurse -ErrorAction SilentlyContinue |
    Sort-Object FullName -Descending |
    Select-Object -First 1 -ExpandProperty FullName
if (-not $csc) { throw "csc.exe not found." }

$src = Join-Path $PSScriptRoot "Program.cs"
$builtTargets = @()
if ($Mode -eq "customer" -or $Mode -eq "all") {
    $outCust = Join-Path $projRoot "ATC-Customer.exe"
    Write-Host "4/5 Compiling $outCust..."
    & $csc /nologo /target:winexe /optimize+ /reference:System.Windows.Forms.dll /reference:System.Drawing.dll /reference:System.Net.Http.dll /out:$outCust $src
    if ($LASTEXITCODE -ne 0) { throw "Failed compiling ATC-Customer.exe" }
    $builtTargets += $outCust
}
if ($Mode -eq "admin" -or $Mode -eq "all") {
    $outAdmin = Join-Path $projRoot "ATC-Admin.exe"
    Write-Host "5/5 Compiling $outAdmin..."
    & $csc /nologo /target:winexe /optimize+ /reference:System.Windows.Forms.dll /reference:System.Drawing.dll /reference:System.Net.Http.dll /out:$outAdmin $src
    if ($LASTEXITCODE -ne 0) { throw "Failed compiling ATC-Admin.exe" }
    $builtTargets += $outAdmin
}

# Optional Authenticode signing (supports Cert store thumbprint OR PFX file path)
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

if ($builtTargets.Count -gt 0) {
    $sigStatus = "Unknown"
    for ($i = 0; $i -lt 5; $i++) {
        try {
            $sigStatus = (Get-AuthenticodeSignature $builtTargets[0]).Status
            break
        } catch {
            Start-Sleep -Milliseconds 300
        }
    }
    if (-not $signed) {
        Write-Warning "No Authenticode certificate configured (ATC_CERT_THUMBPRINT / ATC_PFX_PATH). Signature status: $sigStatus."
    }
    Write-Host "EXE build completed inside $projRoot (Signature=$sigStatus)"
}
