$ErrorActionPreference = "Stop"
$projRoot = Split-Path -Parent $PSScriptRoot
Push-Location $projRoot
try {
  node scripts/atc-cli.js dev
} finally {
  Pop-Location
}
