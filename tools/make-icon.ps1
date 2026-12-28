$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $PSScriptRoot
$assets = Join-Path $Root "assets"
$logoPng = Join-Path $assets "logo.png"
$icoPath = Join-Path $assets "santa.ico"

if (-not (Test-Path $logoPng)) {
  throw "App logo not found: $logoPng"
}

if ((Test-Path $icoPath) -and ((Get-Item $icoPath).LastWriteTimeUtc -ge (Get-Item $logoPng).LastWriteTimeUtc)) {
  Write-Output "Icon is up to date: $icoPath"
  exit 0
}

$pngBytes = [System.IO.File]::ReadAllBytes($logoPng)

# ICO container with one 256x256 PNG image: the owl app logo.
$fs = [System.IO.File]::Create($icoPath)
$bw = New-Object System.IO.BinaryWriter $fs
try {
  $bw.Write([UInt16]0)
  $bw.Write([UInt16]1)
  $bw.Write([UInt16]1)
  $bw.Write([Byte]0)
  $bw.Write([Byte]0)
  $bw.Write([Byte]0)
  $bw.Write([Byte]0)
  $bw.Write([UInt16]1)
  $bw.Write([UInt16]32)
  $bw.Write([UInt32]$pngBytes.Length)
  $bw.Write([UInt32]22)
  $bw.Write($pngBytes)
  $bw.Flush()
} finally {
  $bw.Dispose()
  $fs.Dispose()
}

Write-Output "Icon written: $icoPath"
