$ErrorActionPreference = "Stop"
$scriptRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$projectRoot = (Resolve-Path (Join-Path $scriptRoot "..")).Path
$statePath = Join-Path $projectRoot "var\museum-showcase-launcher.json"
$profileMarker = "DocumentingNationalResilience\MuseumKiosk"

$browserProcesses = Get-CimInstance Win32_Process -ErrorAction SilentlyContinue |
    Where-Object {
        $_.Name -match "^(msedge|chrome)\.exe$" -and
        $_.CommandLine -and
        $_.CommandLine.Contains($profileMarker)
    }

foreach ($process in $browserProcesses) {
    Stop-Process -Id $process.ProcessId -Force -ErrorAction SilentlyContinue
}

$stoppedProcessIds = @()
if (Test-Path -LiteralPath $statePath) {
    $state = Get-Content -LiteralPath $statePath -Encoding utf8 | ConvertFrom-Json
    foreach ($processId in @($state.StartedProcessIds)) {
        if ($processId -and (Get-Process -Id $processId -ErrorAction SilentlyContinue)) {
            Stop-Process -Id $processId -Force -ErrorAction SilentlyContinue
            $stoppedProcessIds += $processId
        }
    }
    Remove-Item -LiteralPath $statePath -Force -ErrorAction SilentlyContinue
}

Write-Host ("Closed {0} museum kiosk browser process(es)." -f @($browserProcesses).Count) -ForegroundColor Green
if ($stoppedProcessIds.Count -gt 0) {
    Write-Host ("Stopped {0} service process(es) started by the showcase launcher." -f $stoppedProcessIds.Count) -ForegroundColor Green
}
else {
    Write-Host "No services started by the one-click launcher needed to be stopped." -ForegroundColor DarkGray
}
