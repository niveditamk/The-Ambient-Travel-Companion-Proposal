param([switch]$Verify, [switch]$Predict)
$target = Join-Path $PSScriptRoot "ambient-travel-companion\apps\desktop\launch-atc.ps1"
& $target @PSBoundParameters
