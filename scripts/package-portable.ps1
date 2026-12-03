# Builds the portable folder release.
#
# Output: dist-portable/HoK-Draft-Hub/
#   HoK Draft Hub.exe     the app
#   heroes/               loose hero art, scanned at startup
#   README.txt            operator notes
#
# Requires `cargo build --release` to have run first (or pass -Build).

param(
    [switch]$Build
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$out = Join-Path $root 'dist-portable\HoK-Draft-Hub'
$exe = Join-Path $root 'src-tauri\target\release\hok-draft-hub.exe'
$srcAssets = Join-Path $root 'src\Assets'

if ($Build) {
    Push-Location $root
    try {
        cargo build --manifest-path src-tauri\Cargo.toml --release
        if ($LASTEXITCODE -ne 0) { throw "cargo build failed ($LASTEXITCODE)" }
    } finally {
        Pop-Location
    }
}

if (-not (Test-Path $exe)) {
    throw "Release exe not found: $exe`nRun with -Build, or 'cargo build --release' first."
}

Write-Host "Assembling portable folder..."
if (Test-Path $out) { Remove-Item $out -Recurse -Force }
New-Item -ItemType Directory -Force -Path $out | Out-Null

Copy-Item $exe (Join-Path $out 'HoK Draft Hub.exe') -Force

# Seed the loose hero pack from the bundled art so the folder is useful on day
# one. Names follow the Name_icon / Name_pick convention the app scans for.
#
# The bundled art is not perfectly consistent (`Gan & Mo` icon vs `Ganmo` pick),
# so icons and picks are paired on a normalised key rather than raw filenames.
$heroesDir = Join-Path $out 'heroes'
New-Item -ItemType Directory -Force -Path $heroesDir | Out-Null

$iconDir = Join-Path $srcAssets 'HeroIcon'
$pickDir = Join-Path $srcAssets 'HeroPick'

$normalise = {
    param($s)
    ($s -replace '[^A-Za-z0-9]', '').ToLowerInvariant()
}

# Display name and icon file, keyed by normalised name.
$icons = @{}
foreach ($f in Get-ChildItem $iconDir -Filter *.png) {
    $display = $f.BaseName -replace '^180px-', '' -replace '_Hero_Icon$', '' -replace '_', ' '
    $icons[(& $normalise $display)] = [pscustomobject]@{ Display = $display; Path = $f.FullName }
}

$picks = @{}
foreach ($f in Get-ChildItem $pickDir -Filter *.png) {
    if ($f.BaseName -eq 'idle') { continue }
    $picks[(& $normalise $f.BaseName)] = $f.FullName
}

$copied = 0
$unpaired = @()
foreach ($key in $icons.Keys) {
    $icon = $icons[$key]
    $pickPath = $picks[$key]
    if (-not $pickPath) {
        $unpaired += $icon.Display
        continue
    }
    $safe = $icon.Display -replace '[\\/:*?"<>|]', ''
    Copy-Item $icon.Path (Join-Path $heroesDir "$safe`_icon.png") -Force
    Copy-Item $pickPath (Join-Path $heroesDir "$safe`_pick.png") -Force
    $copied += 2
}

if ($unpaired.Count -gt 0) {
    Write-Warning "Heroes without pick art (skipped): $($unpaired -join ', ')"
}

$readme = @'
HoK Draft Hub — phiên bản portable
==================================
Phiên bản: __VERSION__

Cách chạy:  nhấn đôi vào file "HoK Draft Hub.exe"

Phần mềm mở ra 3 cửa sổ:
  - Control Hub    bảng điều khiển (Setup / Draft / Overlay / Series / Heroes / Assets)
  - Draft Overlay  thanh hiển thị lên sóng (kích thước cố định, kéo đi được)
  - Series Ban     danh sách tướng bị khoá qua các game (kích thước cố định)

Thêm tướng mới
--------------
Bỏ ảnh tướng vào thư mục "heroes" nằm ngay cạnh file này, sau đó mở
Control Hub -> tab Heroes -> bấm "Quét lại thư mục".

Cách đặt tên:
  Tên.png             một ảnh dùng cho cả icon và ảnh pick
  Tên_icon.png        ảnh vuông (icon)
  Tên_pick.png        ảnh dọc (thẻ pick)

Cần đủ cả icon và pick thì tướng mới xuất hiện. Dùng tên trùng với
tướng đã có để thay ảnh của tướng đó.

Lưu dữ liệu
-----------
Hai file trong %APPDATA%\com.hokdrafter.hub\HoK Draft Hub\ :

  session.json   trận đang đấu: tên đội, tướng, điểm, lịch sử series
  config.json    tướng bạn tự thêm, và ảnh giao diện bạn đã thay

Thoát bình thường sẽ xoá session, nên lần mở sau bắt đầu với bàn trắng.
File config.json vẫn được giữ, nên tướng và ảnh của bạn không mất.

Nếu phần mềm bị tắt đột ngột (mất điện, treo máy), trận đang đấu sẽ
được khôi phục ở lần mở sau — không mất dữ liệu giữa buổi phát sóng.

Yêu cầu
-------
Windows 10/11 có WebView2 (Windows hiện tại đã có sẵn).
Không cần cài đặt.
'@

# Stamp the version so the shipped folder can be identified without opening it.
$version = (Get-Content (Join-Path $root 'package.json') -Raw | ConvertFrom-Json).version
$readme = $readme.Replace('__VERSION__', $version)

Set-Content -Path (Join-Path $out 'README.txt') -Value $readme -Encoding UTF8

$size = [math]::Round(((Get-ChildItem $out -Recurse -File | Measure-Object Length -Sum).Sum / 1MB), 1)
$heroCount = (Get-ChildItem $heroesDir -File).Count

Write-Host ""
Write-Host "Done: $out"
Write-Host "  version     : $version"
Write-Host "  hero images : $heroCount"
Write-Host "  total size  : $size MB"
