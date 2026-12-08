param(
    [ValidateSet("ar", "en")]
    [string]$Locale = "ar",

    [string]$MuseumBaseUrl = "http://localhost:3001",

    [int[]]$MonitorIndexes = @(),

    [switch]$SkipServiceStart,

    [switch]$ServicesOnly,

    [switch]$PreflightOnly,

    [ValidateSet("Portrait", "PortraitFlipped", "Keep")]
    [string]$WallOrientation = "Portrait",

    [ValidateSet("Landscape", "LandscapeFlipped")]
    [string]$BookOrientation = "Landscape"
)

$ErrorActionPreference = "Stop"
trap {
    Write-Host ""
    Write-Host ("SHOWCASE STARTUP STOPPED: {0}" -f $_.Exception.Message) -ForegroundColor Red
    exit 1
}

$scriptRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$projectRoot = (Resolve-Path (Join-Path $scriptRoot "..")).Path
$logsRoot = Join-Path $projectRoot "logs"
$stateRoot = Join-Path $projectRoot "var"
$statePath = Join-Path $stateRoot "museum-showcase-launcher.json"
$launcherPath = Join-Path $scriptRoot "Start-MuseumShowcase.ps1"
$orientationPath = Join-Path $scriptRoot "Set-MuseumWallDisplayOrientation.ps1"

New-Item -ItemType Directory -Path $logsRoot -Force | Out-Null
New-Item -ItemType Directory -Path $stateRoot -Force | Out-Null

function Get-CorepackPath {
    $command = Get-Command "corepack.cmd" -ErrorAction SilentlyContinue
    if ($command) {
        return $command.Source
    }

    $candidate = "C:\Program Files\nodejs\corepack.cmd"
    if (Test-Path -LiteralPath $candidate) {
        return $candidate
    }

    throw "Corepack was not found. Install the project Node.js version before running the showcase."
}

function Test-Endpoint {
    param([string]$Url)

    try {
        $response = Invoke-WebRequest -UseBasicParsing -Uri $Url -TimeoutSec 3
        return $response.StatusCode -ge 200 -and $response.StatusCode -lt 400
    }
    catch {
        return $false
    }
}

function Wait-Endpoint {
    param(
        [string]$Name,
        [string]$Url,
        [int]$TimeoutSeconds = 45
    )

    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
    do {
        if (Test-Endpoint -Url $Url) {
            Write-Host ("  READY  {0}" -f $Name) -ForegroundColor Green
            return
        }
        Start-Sleep -Milliseconds 750
    } while ((Get-Date) -lt $deadline)

    throw "$Name did not become ready at $Url within $TimeoutSeconds seconds. Check the matching showcase log in '$logsRoot'."
}

function Close-ShowcaseBrowsers {
    $profileMarker = "DocumentingNationalResilience\MuseumKiosk"
    $processes = Get-CimInstance Win32_Process -ErrorAction SilentlyContinue |
        Where-Object {
            $_.Name -match "^(msedge|chrome)\.exe$" -and
            $_.CommandLine -and
            $_.CommandLine.Contains($profileMarker)
        }

    foreach ($process in $processes) {
        Stop-Process -Id $process.ProcessId -Force -ErrorAction SilentlyContinue
    }

    if (@($processes).Count -gt 0) {
        Start-Sleep -Seconds 1
        Write-Host "Closed the previous museum kiosk windows." -ForegroundColor DarkGray
    }
}

function Show-Monitors {
    param([System.Windows.Forms.Screen[]]$Screens)

    Write-Host "Detected displays:" -ForegroundColor Cyan
    for ($index = 0; $index -lt $Screens.Count; $index++) {
        $screen = $Screens[$index]
        $role = if ($screen.Primary) { " laptop console (primary)" } else { " wall candidate" }
        Write-Host ("  [{0}] {1}  {2}x{3} at {4},{5}{6}" -f $index, $screen.DeviceName, $screen.Bounds.Width, $screen.Bounds.Height, $screen.Bounds.X, $screen.Bounds.Y, $role)
    }
}

$corepack = Get-CorepackPath
$services = @(
    @{ Name = "API"; Package = "@wathiqa/api"; Port = 4000; Url = "http://127.0.0.1:4000/v1/health" },
    @{ Name = "Public web"; Package = "@wathiqa/web"; Port = 3000; Url = "http://127.0.0.1:3000/ar" },
    @{ Name = "Museum"; Package = "@wathiqa/museum"; Port = 3001; Url = "http://127.0.0.1:3001/ar/console" },
    @{ Name = "Admin"; Package = "@wathiqa/admin"; Port = 3002; Url = "http://127.0.0.1:3002/ar" }
)
$startedPorts = @()
$startedProcessIds = @()

if (Test-Path -LiteralPath $statePath) {
    try {
        $previousState = Get-Content -LiteralPath $statePath -Encoding utf8 | ConvertFrom-Json
        $startedProcessIds = @($previousState.StartedProcessIds) |
            Where-Object { $_ -and (Get-Process -Id $_ -ErrorAction SilentlyContinue) }
    }
    catch {
        $startedProcessIds = @()
    }
}

Write-Host "" 
Write-Host "Documenting National Resilience - Museum Showcase" -ForegroundColor Cyan
Write-Host "==================================================" -ForegroundColor Cyan

if (-not $SkipServiceStart) {
    $missingBuild = @(
        "apps/web/.next/BUILD_ID",
        "apps/museum/.next/BUILD_ID",
        "apps/admin/.next/BUILD_ID"
    ) | Where-Object { -not (Test-Path -LiteralPath (Join-Path $projectRoot $_)) }

    if ($missingBuild.Count -gt 0) {
        Write-Host "Optimized application files are missing. Building once..." -ForegroundColor Yellow
        Push-Location $projectRoot
        try {
            & $corepack pnpm build
            if ($LASTEXITCODE -ne 0) {
                throw "Production build failed."
            }
        }
        finally {
            Pop-Location
        }
    }

    Write-Host "Checking application services..." -ForegroundColor Cyan
    foreach ($service in $services) {
        if (Test-Endpoint -Url $service.Url) {
            Write-Host ("  ONLINE {0}" -f $service.Name) -ForegroundColor Green
            continue
        }

        $slug = $service.Name.ToLowerInvariant().Replace(" ", "-")
        $outLog = Join-Path $logsRoot "showcase-$slug.out.log"
        $errLog = Join-Path $logsRoot "showcase-$slug.err.log"
        Start-Process `
            -FilePath $corepack `
            -ArgumentList @("pnpm", "--filter", $service.Package, "start") `
            -WorkingDirectory $projectRoot `
            -WindowStyle Hidden `
            -RedirectStandardOutput $outLog `
            -RedirectStandardError $errLog | Out-Null
        $startedPorts += $service.Port
        Write-Host ("  START  {0}" -f $service.Name) -ForegroundColor Yellow
    }

    foreach ($service in $services) {
        Wait-Endpoint -Name $service.Name -Url $service.Url
    }

    foreach ($port in $startedPorts) {
        $listeners = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
        $startedProcessIds += @($listeners | Select-Object -ExpandProperty OwningProcess)
    }
    $startedProcessIds = @($startedProcessIds | Select-Object -Unique)

    @{ StartedProcessIds = $startedProcessIds; StartedAt = (Get-Date).ToString("o") } |
        ConvertTo-Json |
        Set-Content -LiteralPath $statePath -Encoding utf8
}

if ($ServicesOnly) {
    Write-Host "All four application services are ready." -ForegroundColor Green
    exit 0
}

Add-Type -AssemblyName System.Windows.Forms
$screens = @([System.Windows.Forms.Screen]::AllScreens | Sort-Object { $_.Bounds.X }, { $_.Bounds.Y })
Show-Monitors -Screens $screens

$consoleIndex = -1
$wallIndexes = @()

if ($MonitorIndexes.Count -gt 0) {
    if ($MonitorIndexes.Count -ne 3 -or @($MonitorIndexes | Select-Object -Unique).Count -ne 3) {
        throw "Pass exactly three different wall-display indexes in document, book, video order."
    }
    $wallIndexes = @($MonitorIndexes)
    $consoleIndex = 0..($screens.Count - 1) |
        Where-Object { $screens[$_].Primary -and $_ -notin $wallIndexes } |
        Select-Object -First 1
}
else {
    if ($screens.Count -ne 4) {
        throw "Automatic setup requires exactly four independent displays: the primary laptop screen and three external wall screens. Windows currently reports $($screens.Count). Connect the screens, choose Extend, and run again."
    }

    $consoleIndex = 0..($screens.Count - 1) |
        Where-Object { $screens[$_].Primary } |
        Select-Object -First 1
    $wallIndexes = @(0..($screens.Count - 1) | Where-Object { $_ -ne $consoleIndex })
}

if ($null -eq $consoleIndex -or $consoleIndex -lt 0) {
    throw "The primary laptop display could not be identified outside the wall-display selection. Mark the laptop as the main display in Windows and run again."
}

foreach ($index in $wallIndexes) {
    if ($index -lt 0 -or $index -ge $screens.Count) {
        throw "Display index $index is invalid."
    }
}

Write-Host "" 
Write-Host ("Automatic mapping: laptop console [{0}], document [{1}], book [{2}], video [{3}]" -f $consoleIndex, $wallIndexes[0], $wallIndexes[1], $wallIndexes[2]) -ForegroundColor Cyan

if ($PreflightOnly) {
    Write-Host "Preflight passed. Screen 1 and 3: portrait. Screen 2 (book): landscape. Display settings have not been changed." -ForegroundColor Green
    Write-Host "Run START_MUSEUM_SHOWCASE.cmd to launch the experience." -ForegroundColor Green
    exit 0
}

if ($WallOrientation -ne "Keep") {
    # Rotation can change Windows' display ordering. Preserve device identities before changing it.
    $wallDevices = @($wallIndexes | ForEach-Object { $screens[$_].DeviceName })
    $consoleDevice = $screens[$consoleIndex].DeviceName
    Write-Host "Configuring portrait document, landscape book, and portrait video displays..." -ForegroundColor Cyan
    & $orientationPath -Orientation $WallOrientation -BookOrientation $BookOrientation -DeviceNames $wallDevices
    $screens = @([System.Windows.Forms.Screen]::AllScreens | Sort-Object { $_.Bounds.X }, { $_.Bounds.Y })
    $wallIndexes = @($wallDevices | ForEach-Object {
        $device = $_
        $matches = @(0..($screens.Count - 1) | Where-Object { $screens[$_].DeviceName -eq $device })
        if ($matches.Count -ne 1) { throw "Display $device disconnected during orientation setup. Run the showcase again after reconnecting it." }
        $matches[0]
    })
    $consoleIndex = 0..($screens.Count - 1) | Where-Object { $screens[$_].DeviceName -eq $consoleDevice } | Select-Object -First 1
    if ($null -eq $consoleIndex) { throw "The laptop display disconnected during orientation setup." }
    Show-Monitors -Screens $screens
}

Close-ShowcaseBrowsers

& $launcherPath -Role all -Locale $Locale -MuseumBaseUrl $MuseumBaseUrl -MonitorIndexes $wallIndexes
& $launcherPath -Role console -Locale $Locale -MuseumBaseUrl $MuseumBaseUrl -MonitorIndexes @($consoleIndex)

Write-Host "Waiting for all three wall displays to register..." -ForegroundColor Cyan
$ready = $false
for ($attempt = 1; $attempt -le 10; $attempt++) {
    Start-Sleep -Seconds 3
    Push-Location $projectRoot
    try {
        & $corepack pnpm museum:check -- --base-url $MuseumBaseUrl --locale $Locale
        if ($LASTEXITCODE -eq 0) {
            $ready = $true
            break
        }
    }
    finally {
        Pop-Location
    }
}

if (-not $ready) {
    throw "The applications are running, but the three wall displays did not all report online. Check the HDMI inputs and Windows display arrangement."
}

Write-Host "" 
Write-Host "SHOWCASE READY - laptop console and all three wall screens are online." -ForegroundColor Green
Write-Host "Press Alt+F4 on a kiosk screen only if you need to close it." -ForegroundColor DarkGray
