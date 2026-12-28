$ErrorActionPreference = "SilentlyContinue"
$root = $PSScriptRoot
$pidFile = Join-Path $root "data\app-runtime\atc-pids.json"

if (-not (Test-Path $pidFile)) {
  Write-Host "No active START-ATC PID registry found ($pidFile). Nothing to stop."
  exit 0
}

$entries = @()
try {
  $parsed = Get-Content $pidFile -Raw | ConvertFrom-Json
  if ($parsed) { $entries = @($parsed) }
} catch {
  Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
  exit 0
}

foreach ($entry in $entries) {
  $targetPid = [int]$entry.pid
  if ($targetPid -le 0) { continue }
  $proc = Get-Process -Id $targetPid -ErrorAction SilentlyContinue
  if ($proc) {
    Write-Host "Stopping ATC process '$($entry.name)' (PID $targetPid, port $($entry.port))..."
    & taskkill.exe /PID $targetPid /T /F | Out-Null
  }
}

Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
Write-Host "All ATC services recorded by START-ATC have been safely stopped."
