$ErrorActionPreference = "SilentlyContinue"

$Root = Split-Path -Parent $PSScriptRoot
$exe = Join-Path $Root "dist\SANTA\SANTA.exe"

function Start-WithBun {
  $bun = $env:FREEBUFF_BUN
  if (-not $bun) {
    $cmd = Get-Command bun -ErrorAction SilentlyContinue
    if ($cmd) { $bun = $cmd.Source }
  }
  if (-not $bun) {
    $candidates = @(
      (Join-Path $env:LOCALAPPDATA "Programs\@codebufffreebuff-desktop\resources\bun\bun.exe"),
      (Join-Path $env:USERPROFILE ".bun\bin\bun.exe")
    )
    foreach ($c in $candidates) {
      if ($c -and (Test-Path $c)) { $bun = $c; break }
    }
  }
  if (-not $bun) {
    Add-Type -AssemblyName System.Windows.Forms
    [void][System.Windows.Forms.MessageBox]::Show(
      "SANTA could not start. Install Bun from https://bun.sh and try again.",
      "S.A.N.T.A",
      [System.Windows.Forms.MessageBoxButtons]::OK,
      [System.Windows.Forms.MessageBoxIcon]::Warning
    )
    return
  }
  Start-Process -FilePath $bun -ArgumentList @("run", "src\server.ts") -WorkingDirectory $Root -WindowStyle Hidden
}

# Use the compiled app when this PC allows it. Otherwise start from the source with Bun.
$started = $false
if (Test-Path $exe) {
  try {
    $p = Start-Process -FilePath $exe -WorkingDirectory (Split-Path $exe) -PassThru
    if ($p -and -not $p.HasExited) { $started = $true }
  } catch {
    $started = $false
  }
}
if (-not $started) {
  Start-WithBun
}
