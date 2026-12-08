function Get-MuseumDisplayOrientationPlan {
    param(
        [Parameter(Mandatory = $true)] [string[]]$DeviceNames,
        [ValidateSet("Portrait", "PortraitFlipped")] [string]$WallOrientation = "Portrait",
        [ValidateSet("Landscape", "LandscapeFlipped")] [string]$BookOrientation = "Landscape"
    )

    if ($DeviceNames.Count -ne 3 -or @($DeviceNames | Select-Object -Unique).Count -ne 3 -or @($DeviceNames | Where-Object { [string]::IsNullOrWhiteSpace($_) }).Count) {
        throw "Select three different displays in document, book, video order."
    }

    $portrait = if ($WallOrientation -eq "Portrait") { 1 } else { 3 }
    $landscape = if ($BookOrientation -eq "Landscape") { 0 } else { 2 }
    $roles = @("Document", "Book", "Video")
    for ($index = 0; $index -lt 3; $index++) {
        [pscustomobject]@{
            DeviceName = $DeviceNames[$index]
            Role = $roles[$index]
            Orientation = $(if ($index -eq 1) { $landscape } else { $portrait })
            Portrait = $index -ne 1
        }
    }
}
