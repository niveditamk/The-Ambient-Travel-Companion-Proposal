$ErrorActionPreference = "SilentlyContinue"
$projRoot = Split-Path -Parent $PSScriptRoot
Push-Location $projRoot
try {
  node scripts/atc-cli.js stop
} finally {
  Pop-Location
}
