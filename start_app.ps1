# Starts the RealWaste Sorter on Windows. First run creates .venv and installs CPU-only PyTorch.
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

if (-not (Test-Path ".venv\Scripts\python.exe")) {
    Write-Host "First run: creating virtual environment (a few minutes)..."
    python -m venv .venv
    .\.venv\Scripts\python.exe -m pip install --upgrade pip
    .\.venv\Scripts\python.exe -m pip install torch==2.15.0 torchvision==0.29.2 --index-url https://download.pytorch.org/whl/cpu
    .\.venv\Scripts\python.exe -m pip install -r requirements.txt
}

if (Test-Path ".app.pid") {
    $old = Get-Content ".app.pid"
    if (Get-Process -Id $old -ErrorAction SilentlyContinue) {
        Write-Host "The app is already running. Opening http://127.0.0.1:5000"
        Start-Process "http://127.0.0.1:5000"
        exit 0
    }
}

$proc = Start-Process -FilePath ".\.venv\Scripts\python.exe" -ArgumentList "app.py" `
        -RedirectStandardOutput "app.log" -RedirectStandardError "app.err.log" -PassThru -WindowStyle Hidden
$proc.Id | Out-File ".app.pid" -Encoding ascii
Write-Host "Starting the model..."
Start-Sleep -Seconds 6
Start-Process "http://127.0.0.1:5000"
Write-Host "RealWaste Sorter is running at http://127.0.0.1:5000 (PID $($proc.Id))."
Write-Host "Run stop_app.ps1 to stop it."
