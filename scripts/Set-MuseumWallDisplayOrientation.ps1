param(
    [ValidateSet("Portrait", "PortraitFlipped")]
    [string]$Orientation = "Portrait",
    [ValidateSet("Landscape", "LandscapeFlipped")]
    [string]$BookOrientation = "Landscape",
    [string[]]$DeviceNames = @()
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Windows.Forms
. (Join-Path $PSScriptRoot "Museum-DisplayLayout.ps1")

if (-not ("MuseumDisplayMode" -as [type])) {
    Add-Type @"
using System;
using System.Runtime.InteropServices;

public static class MuseumDisplayMode
{
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    public struct DevMode
    {
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string dmDeviceName;
        public ushort dmSpecVersion;
        public ushort dmDriverVersion;
        public ushort dmSize;
        public ushort dmDriverExtra;
        public uint dmFields;
        public int dmPositionX;
        public int dmPositionY;
        public uint dmDisplayOrientation;
        public uint dmDisplayFixedOutput;
        public short dmColor;
        public short dmDuplex;
        public short dmYResolution;
        public short dmTTOption;
        public short dmCollate;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string dmFormName;
        public ushort dmLogPixels;
        public uint dmBitsPerPel;
        public uint dmPelsWidth;
        public uint dmPelsHeight;
        public uint dmDisplayFlags;
        public uint dmDisplayFrequency;
        public uint dmICMMethod;
        public uint dmICMIntent;
        public uint dmMediaType;
        public uint dmDitherType;
        public uint dmReserved1;
        public uint dmReserved2;
        public uint dmPanningWidth;
        public uint dmPanningHeight;
    }

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    public static extern bool EnumDisplaySettings(string deviceName, int modeNumber, ref DevMode mode);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    public static extern int ChangeDisplaySettingsEx(
        string deviceName,
        ref DevMode mode,
        IntPtr window,
        uint flags,
        IntPtr parameter
    );

}
"@
}

$enumCurrentSettings = -1
$dmDisplayOrientation = 0x00000080
$dmPelsWidth = 0x00080000
$dmPelsHeight = 0x00100000
$cdsUpdateRegistry = 0x00000001
$cdsTest = 0x00000002
$dispChangeSuccessful = 0
$wallScreens = @([System.Windows.Forms.Screen]::AllScreens | Where-Object { -not $_.Primary } | Sort-Object { $_.Bounds.X }, { $_.Bounds.Y })
if ($DeviceNames.Count -eq 0) {
    if ($wallScreens.Count -ne 3) {
        throw "Automatic orientation requires exactly three external displays. Windows currently reports $($wallScreens.Count)."
    }
    $DeviceNames = @($wallScreens | ForEach-Object { $_.DeviceName })
}
$plan = @(Get-MuseumDisplayOrientationPlan -DeviceNames $DeviceNames -WallOrientation $Orientation -BookOrientation $BookOrientation)
foreach ($item in $plan) {
    if ($item.DeviceName -notin $wallScreens.DeviceName) {
        throw "Display $($item.DeviceName) is unavailable or is the primary laptop display. No orientation changes were applied."
    }
}

$pendingChanges = @()
foreach ($screen in $plan) {
    $targetOrientation = $screen.Orientation
    $mode = New-Object MuseumDisplayMode+DevMode
    $mode.dmSize = [Runtime.InteropServices.Marshal]::SizeOf($mode)

    if (-not [MuseumDisplayMode]::EnumDisplaySettings($screen.DeviceName, $enumCurrentSettings, [ref]$mode)) {
        throw "Windows could not read the display mode for $($screen.DeviceName)."
    }

    $original = $mode
    if ($mode.dmDisplayOrientation -eq $targetOrientation -and ($mode.dmPelsHeight -gt $mode.dmPelsWidth) -eq $screen.Portrait) {
        Write-Host ("  READY  {0}: {1} already uses {2}x{3}." -f $screen.Role, $screen.DeviceName, $mode.dmPelsWidth, $mode.dmPelsHeight) -ForegroundColor DarkGray
        continue
    }

    if (($mode.dmDisplayOrientation % 2) -ne ($targetOrientation % 2)) {
        $previousWidth = $mode.dmPelsWidth
        $mode.dmPelsWidth = $mode.dmPelsHeight
        $mode.dmPelsHeight = $previousWidth
    }

    $mode.dmDisplayOrientation = $targetOrientation
    $mode.dmFields = $mode.dmFields -bor $dmDisplayOrientation -bor $dmPelsWidth -bor $dmPelsHeight

    $testResult = [MuseumDisplayMode]::ChangeDisplaySettingsEx(
        $screen.DeviceName,
        [ref]$mode,
        [IntPtr]::Zero,
        $cdsTest,
        [IntPtr]::Zero
    )
    if ($testResult -ne $dispChangeSuccessful) {
        throw "The graphics driver rejected the $($screen.Role) orientation for $($screen.DeviceName) (Windows result $testResult). No orientation changes were applied."
    }

    $pendingChanges += [pscustomobject]@{ Screen = $screen; Mode = $mode; Original = $original }
}

$appliedChanges = @()
try {
    foreach ($change in $pendingChanges) {
        $mode = $change.Mode
        $applyResult = [MuseumDisplayMode]::ChangeDisplaySettingsEx(
            $change.Screen.DeviceName,
            [ref]$mode,
            [IntPtr]::Zero,
            $cdsUpdateRegistry,
            [IntPtr]::Zero
        )
        if ($applyResult -ne $dispChangeSuccessful) {
            throw "Windows could not apply the $($change.Screen.Role) orientation for $($change.Screen.DeviceName) (Windows result $applyResult)."
        }

        $appliedChanges += $change
        Start-Sleep -Seconds 1
    }

    if ($pendingChanges.Count -gt 0) {
        Start-Sleep -Seconds 2
    }

    foreach ($screen in $plan) {
        $mode = New-Object MuseumDisplayMode+DevMode
        $mode.dmSize = [Runtime.InteropServices.Marshal]::SizeOf($mode)
        $read = [MuseumDisplayMode]::EnumDisplaySettings($screen.DeviceName, $enumCurrentSettings, [ref]$mode)
        if (-not $read -or $mode.dmDisplayOrientation -ne $screen.Orientation -or ($mode.dmPelsHeight -gt $mode.dmPelsWidth) -ne $screen.Portrait) {
            throw "$($screen.Role) orientation verification failed for $($screen.DeviceName)."
        }

        Write-Host ("  READY  {0}: {1} at {2}x{3}." -f $screen.Role, $screen.DeviceName, $mode.dmPelsWidth, $mode.dmPelsHeight) -ForegroundColor Green
    }
} catch {
    foreach ($change in $appliedChanges) {
        $original = $change.Original
        $restored = [MuseumDisplayMode]::ChangeDisplaySettingsEx($change.Screen.DeviceName, [ref]$original, [IntPtr]::Zero, $cdsUpdateRegistry, [IntPtr]::Zero)
        if ($restored -ne $dispChangeSuccessful) {
            Write-Warning "Restore the orientation of $($change.Screen.DeviceName) in Windows Display settings (result $restored)."
        }
    }
    throw
}
