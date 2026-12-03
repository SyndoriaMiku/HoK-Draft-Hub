Add-Type -AssemblyName System.Drawing

$size = 1024
$bmp = New-Object System.Drawing.Bitmap $size, $size
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = 'AntiAlias'
$g.Clear([System.Drawing.Color]::Transparent)

$pad = 8
$r = 200
$rect = New-Object System.Drawing.Rectangle $pad, $pad, ($size - 2 * $pad), ($size - 2 * $pad)
$path = New-Object System.Drawing.Drawing2D.GraphicsPath
$d = $r * 2
$path.AddArc($rect.X, $rect.Y, $d, $d, 180, 90)
$path.AddArc($rect.Right - $d, $rect.Y, $d, $d, 270, 90)
$path.AddArc($rect.Right - $d, $rect.Bottom - $d, $d, $d, 0, 90)
$path.AddArc($rect.X, $rect.Bottom - $d, $d, $d, 90, 90)
$path.CloseFigure()

$navyTop = [System.Drawing.Color]::FromArgb(255, 10, 32, 58)
$navyBottom = [System.Drawing.Color]::FromArgb(255, 2, 16, 33)
$bgBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
    (New-Object System.Drawing.Point 0, 0),
    (New-Object System.Drawing.Point 0, $size),
    $navyTop, $navyBottom)
$g.FillPath($bgBrush, $path)

$edge = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(90, 120, 180, 255)), 6
$g.DrawPath($edge, $path)

function New-ChevronPath {
    param([bool]$pointRight)
    $p = New-Object System.Drawing.Drawing2D.GraphicsPath
    $cx = 512.0
    $thick = 96.0
    $spread = 168.0
    if ($pointRight) {
        $tip = $cx + 175
        $back = $cx - 235
        $p.AddPolygon(@(
            (New-Object System.Drawing.PointF ($back), ($cx - $thick - $spread)),
            (New-Object System.Drawing.PointF ($tip), ($cx)),
            (New-Object System.Drawing.PointF ($back), ($cx + $thick + $spread)),
            (New-Object System.Drawing.PointF ($back + 236), ($cx + $thick + $spread)),
            (New-Object System.Drawing.PointF ($tip + 236), ($cx)),
            (New-Object System.Drawing.PointF ($back + 236), ($cx - $thick - $spread))
        ))
    } else {
        $tip = $cx - 175
        $back = $cx + 235
        $p.AddPolygon(@(
            (New-Object System.Drawing.PointF ($back), ($cx - $thick - $spread)),
            (New-Object System.Drawing.PointF ($tip), ($cx)),
            (New-Object System.Drawing.PointF ($back), ($cx + $thick + $spread)),
            (New-Object System.Drawing.PointF ($back - 236), ($cx + $thick + $spread)),
            (New-Object System.Drawing.PointF ($tip - 236), ($cx)),
            (New-Object System.Drawing.PointF ($back - 236), ($cx - $thick - $spread))
        ))
    }
    return $p
}

$redPath = New-ChevronPath $false
$redBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
    (New-Object System.Drawing.Point 512, 300),
    (New-Object System.Drawing.Point 512, 724),
    [System.Drawing.Color]::FromArgb(255, 255, 110, 128),
    [System.Drawing.Color]::FromArgb(255, 198, 30, 52))
$g.FillPath($redBrush, $redPath)

$bluePath = New-ChevronPath $true
$blueBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
    (New-Object System.Drawing.Point 512, 300),
    (New-Object System.Drawing.Point 512, 724),
    [System.Drawing.Color]::FromArgb(255, 120, 200, 255),
    [System.Drawing.Color]::FromArgb(255, 22, 104, 196))
$g.FillPath($blueBrush, $bluePath)

$diamond = New-Object System.Drawing.Drawing2D.GraphicsPath
$c = 512.0
$dr = 132.0
$diamond.AddPolygon(@(
    (New-Object System.Drawing.PointF ($c), ($c - $dr)),
    (New-Object System.Drawing.PointF ($c + $dr), ($c)),
    (New-Object System.Drawing.PointF ($c), ($c + $dr)),
    (New-Object System.Drawing.PointF ($c - $dr), ($c))
))
$goldBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
    (New-Object System.Drawing.Point 512, 380),
    (New-Object System.Drawing.Point 512, 644),
    [System.Drawing.Color]::FromArgb(255, 255, 226, 130),
    [System.Drawing.Color]::FromArgb(255, 212, 158, 40))
$g.FillPath($goldBrush, $diamond)

$goldPen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(255, 255, 246, 210)), 10
$g.DrawPath($goldPen, $diamond)

$g.Dispose()
$outDir = "E:\Code\HoK-Draft-Hub\src-tauri\icons"
New-Item -ItemType Directory -Force -Path $outDir | Out-Null
$bmp.Save("$outDir\source-1024.png", [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()
"saved"
