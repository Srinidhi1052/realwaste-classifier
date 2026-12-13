# Stops the RealWaste Sorter started by start_app.ps1.
Set-Location $PSScriptRoot
if (Test-Path ".app.pid") {
    $appPid = Get-Content ".app.pid"
    Stop-Process -Id $appPid -ErrorAction SilentlyContinue
    Remove-Item ".app.pid"
    Write-Host "RealWaste Sorter stopped."
} else {
    Write-Host "The app is not running."
}
