param(
    [string]$SourcePath = (Join-Path $PSScriptRoot "..\resources\icon-source.jpeg"),
    [string]$ResDir = (Join-Path $PSScriptRoot "..\android\app\src\main\res")
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing

if (-not (Test-Path $SourcePath)) {
    throw "Icon source not found: $SourcePath"
}
if (-not (Test-Path $ResDir)) {
    throw "Android res directory not found: $ResDir"
}

$bgColor = [System.Drawing.ColorTranslator]::FromHtml("#F2EEE3")
$srcImage = [System.Drawing.Image]::FromFile((Resolve-Path $SourcePath).Path)

try {
    # Crop inside the rounded corners of the 2048x2048 artwork so no white corner bleeds in.
    # The W mark + N°348 + WADA text sit comfortably within x: 14%..86%, y: 17%..89%.
    $cropRect = New-Object System.Drawing.Rectangle(
        [int][Math]::Round($srcImage.Width * 0.14),
        [int][Math]::Round($srcImage.Height * 0.17),
        [int][Math]::Round($srcImage.Width * 0.72),
        [int][Math]::Round($srcImage.Height * 0.72)
    )

    function Render-Icon {
        param(
            [int]$Size,
            [double]$Scale,
            [double]$UpShiftRatio,
            [bool]$CircularClip,
            [string]$OutPath
        )

        $dir = Split-Path -Parent $OutPath
        if (-not (Test-Path $dir)) {
            New-Item -ItemType Directory -Force -Path $dir | Out-Null
        }

        $bmp = New-Object System.Drawing.Bitmap($Size, $Size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
        $g = [System.Drawing.Graphics]::FromImage($bmp)
        try {
            $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
            $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
            $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
            $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality

            if ($CircularClip) {
                $g.Clear([System.Drawing.Color]::Transparent)
                $path = New-Object System.Drawing.Drawing2D.GraphicsPath
                $path.AddEllipse(0, 0, $Size, $Size)
                $g.SetClip($path)
                $brush = New-Object System.Drawing.SolidBrush($bgColor)
                $g.FillRectangle($brush, 0, 0, $Size, $Size)
                $brush.Dispose()
                $path.Dispose()
            } else {
                $g.Clear($bgColor)
            }

            $drawSize = [float]($Size * $Scale)
            $destX = [float](($Size - $drawSize) / 2.0)
            $destY = [float](($Size - $drawSize) / 2.0 - ($Size * $UpShiftRatio))
            $destRect = New-Object System.Drawing.RectangleF($destX, $destY, $drawSize, $drawSize)

            $g.DrawImage($srcImage, $destRect, $cropRect, [System.Drawing.GraphicsUnit]::Pixel)
        } finally {
            $g.Dispose()
        }

        $bmp.Save($OutPath, [System.Drawing.Imaging.ImageFormat]::Png)
        $bmp.Dispose()
    }

    $densities = @(
        @{ Name = "mipmap-mdpi";    Legacy = 48;  Foreground = 108 },
        @{ Name = "mipmap-hdpi";    Legacy = 72;  Foreground = 162 },
        @{ Name = "mipmap-xhdpi";   Legacy = 96;  Foreground = 216 },
        @{ Name = "mipmap-xxhdpi";  Legacy = 144; Foreground = 324 },
        @{ Name = "mipmap-xxxhdpi"; Legacy = 192; Foreground = 432 }
    )

    foreach ($d in $densities) {
        $folder = Join-Path $ResDir $d.Name
        # Legacy square launcher icon
        Render-Icon -Size $d.Legacy -Scale 0.74 -UpShiftRatio 0.03 -CircularClip $false -OutPath (Join-Path $folder "ic_launcher.png")
        # Legacy round launcher icon (~70% safe zone, slight upward shift to protect "WADA")
        Render-Icon -Size $d.Legacy -Scale 0.70 -UpShiftRatio 0.035 -CircularClip $true -OutPath (Join-Path $folder "ic_launcher_round.png")
        # Adaptive icon foreground (108dp canvas; ~68% safe zone, slight upward shift)
        Render-Icon -Size $d.Foreground -Scale 0.68 -UpShiftRatio 0.035 -CircularClip $false -OutPath (Join-Path $folder "ic_launcher_foreground.png")
    }

    # Ensure adaptive icon XMLs and background color resource use #F2EEE3
    $valuesDir = Join-Path $ResDir "values"
    if (-not (Test-Path $valuesDir)) { New-Item -ItemType Directory -Force -Path $valuesDir | Out-Null }

    $bgXml = @"
<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#F2EEE3</color>
</resources>
"@
    Set-Content -Path (Join-Path $valuesDir "ic_launcher_background.xml") -Value $bgXml -Encoding UTF8

    $anydpiDir = Join-Path $ResDir "mipmap-anydpi-v26"
    if (-not (Test-Path $anydpiDir)) { New-Item -ItemType Directory -Force -Path $anydpiDir | Out-Null }

    $adaptiveXml = @"
<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
"@
    Set-Content -Path (Join-Path $anydpiDir "ic_launcher.xml") -Value $adaptiveXml -Encoding UTF8
    Set-Content -Path (Join-Path $anydpiDir "ic_launcher_round.xml") -Value $adaptiveXml -Encoding UTF8

    Write-Host "Generated all Android mipmap icons (mdpi-xxxhdpi, legacy, round, adaptive) with #F2EEE3 background."
} finally {
    $srcImage.Dispose()
}
