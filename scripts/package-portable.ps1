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
HoK Draft Hub - portable
========================
Version: __VERSION__

Run:  HoK Draft Hub.exe

The app opens three windows:
  - Control Hub   (Setup / Draft / Overlay / Series / Tuong / Assets)
  - Draft Overlay  (fixed size, drag it into place)
  - Series Ban     (fixed size, drag it into place)

Adding heroes
-------------
Put images in the "heroes" folder next to this file, then open
Control Hub -> Tuong -> "Quet lai thu muc".

Naming:
  Ten.png             one file used as both icon and pick art
  Ten_icon.png        square portrait
  Ten_pick.png        tall splash art

Both an icon and a pick are required for a hero to appear. Existing
heroes can be overridden by using the same name.

Saving
------
Two files under %APPDATA%\com.hokdrafter.hub\HoK Draft Hub\ :

  session.json   teams, picks, bans, scores, series history
  config.json    heroes you added, and overlay art you replaced

Closing the app normally clears the session, so the next launch starts
on a blank board. config.json is kept, so your own heroes and art stay.

If the app is closed unexpectedly (crash, power loss), the session is
restored on the next launch so nothing is lost mid-broadcast.

Requirements
------------
Windows 10/11 with WebView2 (preinstalled on current Windows).
No installer needed.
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
