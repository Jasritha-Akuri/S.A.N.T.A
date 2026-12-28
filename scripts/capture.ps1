param(
  [string]$MinimizeTitle = "",
  [int]$MaxWidth = 1440,
  [int]$Quality = 72
)

$ErrorActionPreference = "Stop"

function Write-Result($obj) {
  $obj | ConvertTo-Json -Compress -Depth 4
}

try {
  Add-Type -AssemblyName System.Windows.Forms
  Add-Type -AssemblyName System.Drawing
  Add-Type -AssemblyName PresentationCore
  Add-Type -AssemblyName WindowsBase

  if ($MaxWidth -lt 640) { $MaxWidth = 640 }
  if ($MaxWidth -gt 2560) { $MaxWidth = 2560 }
  if ($Quality -lt 30) { $Quality = 30 }
  if ($Quality -gt 95) { $Quality = 95 }

  if ($MinimizeTitle) {
    $windowScript = Join-Path $PSScriptRoot "window.ps1"
    if (Test-Path $windowScript) {
      & $windowScript -Action minimize -Title $MinimizeTitle | Out-Null
      Start-Sleep -Milliseconds 500
    }
  }

  $bounds = [System.Windows.Forms.SystemInformation]::VirtualScreen
  if ($bounds.Width -le 0 -or $bounds.Height -le 0) {
    throw "No screen was found."
  }

  $bmp = New-Object System.Drawing.Bitmap $bounds.Width, $bounds.Height
  try {
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    try {
      $g.CopyFromScreen($bounds.Left, $bounds.Top, 0, 0, $bmp.Size, [System.Drawing.CopyPixelOperation]::SourceCopy)
    } finally {
      $g.Dispose()
    }

    $outW = $bounds.Width
    $outH = $bounds.Height
    if ($outW -gt $MaxWidth) {
      $outH = [int][Math]::Round($outH * ($MaxWidth / [double]$outW))
      $outW = $MaxWidth
    }

    $outBmp = New-Object System.Drawing.Bitmap $outW, $outH
    try {
      $og = [System.Drawing.Graphics]::FromImage($outBmp)
      try {
        $og.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $og.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
        $og.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
        $og.DrawImage($bmp, 0, 0, $outW, $outH)
      } finally {
        $og.Dispose()
      }

      # Encode as JPEG at the requested quality with the WPF encoder.
      $raw = New-Object System.IO.MemoryStream
      $jpg = New-Object System.IO.MemoryStream
      try {
        $outBmp.Save($raw, [System.Drawing.Imaging.ImageFormat]::Bmp)
        $raw.Position = 0
        $encoder = New-Object System.Windows.Media.Imaging.JpegBitmapEncoder
        $encoder.QualityLevel = $Quality
        $encoder.Frames.Add([System.Windows.Media.Imaging.BitmapFrame]::Create($raw))
        $encoder.Save($jpg)
        $b64 = [Convert]::ToBase64String($jpg.ToArray())
      } finally {
        $raw.Dispose()
        $jpg.Dispose()
      }
    } finally {
      $outBmp.Dispose()
    }
  } finally {
    $bmp.Dispose()
  }

  Write-Result @{
    ok = $true
    width = $bounds.Width
    height = $bounds.Height
    left = $bounds.Left
    top = $bounds.Top
    imageWidth = $outW
    imageHeight = $outH
    mime = "image/jpeg"
    image = $b64
  }
  exit 0
} catch {
  Write-Result @{ ok = $false; error = $_.Exception.Message }
  exit 1
}
