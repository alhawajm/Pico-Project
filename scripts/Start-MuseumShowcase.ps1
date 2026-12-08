param(
    [ValidateSet("all", "console", "document", "photo", "video")]
    [string]$Role = "all",

    [ValidateSet("ar", "en")]
    [string]$Locale = "ar",

    [string]$MuseumBaseUrl = "http://localhost:3001",

    [int[]]$MonitorIndexes = @(),

    [string]$BrowserPath = "",

    [switch]$ListMonitors
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Windows.Forms

if (-not ("MuseumKioskWindow" -as [type])) {
    Add-Type @"
using System;
using System.Runtime.InteropServices;

public static class MuseumKioskWindow
{
    [StructLayout(LayoutKind.Sequential)]
    public struct Rect
    {
        public int Left;
        public int Top;
        public int Right;
        public int Bottom;
    }

    [DllImport("user32.dll", SetLastError = true)]
    public static extern bool SetWindowPos(
        IntPtr window,
        IntPtr insertAfter,
        int x,
        int y,
        int width,
        int height,
        uint flags
    );

    [DllImport("user32.dll")]
    public static extern bool GetWindowRect(IntPtr window, out Rect rect);
}
"@
}

function Get-BrowserPath {
    param([string]$ExplicitPath)

    if ($ExplicitPath) {
        if (-not (Test-Path -LiteralPath $ExplicitPath)) {
            throw "Browser not found at '$ExplicitPath'."
        }
        return (Resolve-Path -LiteralPath $ExplicitPath).Path
    }

    $candidates = @(
        "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
        "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
        "$env:LOCALAPPDATA\Microsoft\Edge\Application\msedge.exe",
        "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
        "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
        "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
    ) | Where-Object { $_ -and (Test-Path -LiteralPath $_) }

    if ($candidates.Count -eq 0) {
        throw "Microsoft Edge or Google Chrome was not found. Pass -BrowserPath with the browser executable."
    }

    return $candidates[0]
}

function Show-Monitors {
    param([System.Windows.Forms.Screen[]]$Screens)

    Write-Host "Detected displays:" -ForegroundColor Cyan
    for ($index = 0; $index -lt $Screens.Count; $index++) {
        $screen = $Screens[$index]
        $primary = if ($screen.Primary) { " primary" } else { "" }
        Write-Host ("  [{0}] {1}  {2}x{3} at {4},{5}{6}" -f $index, $screen.DeviceName, $screen.Bounds.Width, $screen.Bounds.Height, $screen.Bounds.X, $screen.Bounds.Y, $primary)
    }
}

function Wait-VisibleKioskWindow {
    param(
        [string]$ProfilePath,
        [int]$TimeoutSeconds = 15
    )

    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
    do {
        $browserProcesses = Get-CimInstance Win32_Process -ErrorAction SilentlyContinue |
            Where-Object {
                $_.Name -match "^(msedge|chrome)\.exe$" -and
                $_.CommandLine -and
                $_.CommandLine.Contains($ProfilePath)
            }

        foreach ($browserProcess in $browserProcesses) {
            $process = Get-Process -Id $browserProcess.ProcessId -ErrorAction SilentlyContinue
            if ($process -and $process.MainWindowHandle -ne 0) {
                return $process
            }
        }

        Start-Sleep -Milliseconds 250
    } while ((Get-Date) -lt $deadline)

    return $null
}

function Set-KioskWindowBounds {
    param(
        [System.Diagnostics.Process]$Process,
        [System.Windows.Forms.Screen]$Screen,
        [string]$WindowRole
    )

    $showWindow = 0x0040
    $placed = [MuseumKioskWindow]::SetWindowPos(
        $Process.MainWindowHandle,
        [IntPtr]::Zero,
        $Screen.Bounds.X,
        $Screen.Bounds.Y,
        $Screen.Bounds.Width,
        $Screen.Bounds.Height,
        $showWindow
    )

    if (-not $placed) {
        throw "The $WindowRole kiosk window opened but could not be placed on $($Screen.DeviceName)."
    }

    Start-Sleep -Milliseconds 250
    $actualBounds = New-Object MuseumKioskWindow+Rect
    if (-not [MuseumKioskWindow]::GetWindowRect($Process.MainWindowHandle, [ref]$actualBounds)) {
        throw "The $WindowRole kiosk window opened but its display position could not be verified."
    }

    if (
        $actualBounds.Left -ne $Screen.Bounds.X -or
        $actualBounds.Top -ne $Screen.Bounds.Y -or
        ($actualBounds.Right - $actualBounds.Left) -ne $Screen.Bounds.Width -or
        ($actualBounds.Bottom - $actualBounds.Top) -ne $Screen.Bounds.Height
    ) {
        throw "The $WindowRole kiosk window did not remain on $($Screen.DeviceName) after placement."
    }
}

function Start-KioskWindow {
    param(
        [string]$Browser,
        [string]$WindowRole,
        [string]$Url,
        [System.Windows.Forms.Screen]$Screen
    )

    $profileRoot = Join-Path $env:LOCALAPPDATA "DocumentingNationalResilience\MuseumKiosk"
    $profilePath = Join-Path $profileRoot $WindowRole
    New-Item -ItemType Directory -Path $profilePath -Force | Out-Null

    $arguments = @(
        "--user-data-dir=$profilePath",
        "--new-window",
        "--no-first-run",
        "--disable-session-crashed-bubble",
        "--disable-features=Translate,msEdgeSidebarV2",
        "--autoplay-policy=no-user-gesture-required",
        "--overscroll-history-navigation=0",
        "--window-position=$($Screen.Bounds.X),$($Screen.Bounds.Y)",
        "--window-size=$($Screen.Bounds.Width),$($Screen.Bounds.Height)",
        "--kiosk",
        $Url
    )

    Start-Process -FilePath $Browser -ArgumentList $arguments | Out-Null

    $visibleWindow = Wait-VisibleKioskWindow -ProfilePath $profilePath
    if (-not $visibleWindow) {
        throw "The $WindowRole browser started but did not create a visible kiosk window on $($Screen.DeviceName)."
    }

    Set-KioskWindowBounds -Process $visibleWindow -Screen $Screen -WindowRole $WindowRole

    Write-Host ("Launched {0} on {1}: {2}" -f $WindowRole, $Screen.DeviceName, $Url) -ForegroundColor Green
}

$screens = @([System.Windows.Forms.Screen]::AllScreens | Sort-Object { $_.Bounds.X }, { $_.Bounds.Y })
Show-Monitors -Screens $screens

if ($ListMonitors) {
    exit 0
}

$browser = Get-BrowserPath -ExplicitPath $BrowserPath
$baseUrl = $MuseumBaseUrl.TrimEnd("/")
$routes = @{
    console = "/$Locale/console"
    document = "/$Locale/display/document"
    photo = "/$Locale/display/photo"
    video = "/$Locale/display/video"
}

if ($Role -eq "all") {
    if ($MonitorIndexes.Count -eq 0) {
        if ($screens.Count -eq 3) {
            $MonitorIndexes = @(0, 1, 2)
        }
        else {
            throw "Detected $($screens.Count) displays. Run with -ListMonitors, then pass the three wall-display indexes explicitly. Example: -MonitorIndexes 1,2,3"
        }
    }
    if ($MonitorIndexes.Count -ne 3) {
        throw "The all role requires exactly three monitor indexes. Example: -MonitorIndexes 1,2,3"
    }
    if (@($MonitorIndexes | Select-Object -Unique).Count -ne 3) {
        throw "The all role requires three different monitor indexes. Run with -ListMonitors to inspect the mapping."
    }

    $selectedScreens = foreach ($index in $MonitorIndexes) {
        if ($index -lt 0 -or $index -ge $screens.Count) {
            throw "Monitor index $index is invalid. Run with -ListMonitors to inspect the mapping."
        }
        $screens[$index]
    }

    $displayRoles = @("document", "photo", "video")
    for ($index = 0; $index -lt $displayRoles.Count; $index++) {
        $displayRole = $displayRoles[$index]
        Start-KioskWindow -Browser $browser -WindowRole $displayRole -Url "$baseUrl$($routes[$displayRole])" -Screen $selectedScreens[$index]
    }

    Write-Host "All three wall displays launched. Open $baseUrl/$Locale/console on the tablet and confirm 3 of 3 online." -ForegroundColor Cyan
    exit 0
}

$targetIndex = if ($MonitorIndexes.Count -gt 0) { $MonitorIndexes[0] } else { 0 }
if ($targetIndex -lt 0 -or $targetIndex -ge $screens.Count) {
    throw "Monitor index $targetIndex is invalid. Run with -ListMonitors to inspect the mapping."
}

Start-KioskWindow -Browser $browser -WindowRole $Role -Url "$baseUrl$($routes[$Role])" -Screen $screens[$targetIndex]
