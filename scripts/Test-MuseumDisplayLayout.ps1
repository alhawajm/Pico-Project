$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "Museum-DisplayLayout.ps1")

# Test only the plan and syntax. Never change the operator's physical displays in a test.
$devices = @("mock-document", "mock-book", "mock-video")
$plan = @(Get-MuseumDisplayOrientationPlan -DeviceNames $devices)
if (($plan.Orientation -join ",") -ne "1,0,1") { throw "Expected portrait, landscape, portrait." }
if (($plan.DeviceName -join ",") -ne ($devices -join ",")) { throw "Display identities were reordered." }
if (($plan.Role -join ",") -ne "Document,Book,Video") { throw "Incorrect role order." }
$flipped = @(Get-MuseumDisplayOrientationPlan -DeviceNames $devices -WallOrientation PortraitFlipped -BookOrientation LandscapeFlipped)
if (($flipped.Orientation -join ",") -ne "3,2,3") { throw "Incorrect flipped orientation plan." }
foreach ($invalid in @(@("one", "two"), @("one", "one", "three"), @("one", "", "three"))) {
    $rejected = $false
    try { Get-MuseumDisplayOrientationPlan -DeviceNames $invalid | Out-Null } catch { $rejected = $true }
    if (-not $rejected) { throw "An invalid display selection was accepted." }
}
foreach ($file in @("Museum-DisplayLayout.ps1", "Set-MuseumWallDisplayOrientation.ps1", "Start-MuseumExperience.ps1")) {
    $tokens = $null
    $parseErrors = $null
    [System.Management.Automation.Language.Parser]::ParseFile((Join-Path $PSScriptRoot $file), [ref]$tokens, [ref]$parseErrors) | Out-Null
    if ($parseErrors.Count) { throw ($parseErrors | Out-String) }
}
Write-Host "PASS: mixed display orientations, device identities, invalid selections, and launcher syntax. No physical displays changed."
