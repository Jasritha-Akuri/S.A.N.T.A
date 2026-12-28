param(
  [switch]$Shortcut
)

$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $PSScriptRoot
$Bun = $env:FREEBUFF_BUN
if (-not $Bun) {
  $cmd = Get-Command bun -ErrorAction SilentlyContinue
  if ($cmd) { $Bun = $cmd.Source }
}
if (-not $Bun) {
  throw "Bun was not found. Install Bun or run this script from Freebuff."
}

Write-Output "1/4 Making the app icon..."
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "make-icon.ps1")
if ($LASTEXITCODE -ne 0) { throw "Icon generation failed." }
$icon = Join-Path $Root "assets\santa.ico"

$dist = Join-Path $Root "dist"
$appDir = Join-Path $dist "SANTA"
New-Item -ItemType Directory -Force -Path $appDir | Out-Null

Write-Output "2/4 Copying app files..."
foreach ($name in @("public", "scripts")) {
  $target = Join-Path $appDir $name
  if (Test-Path $target) { Remove-Item -Recurse -Force $target }
  Copy-Item -Recurse -Force (Join-Path $Root $name) $target
}
$exe = Join-Path $appDir "SANTA.exe"
if (Test-Path $exe) { Remove-Item -Force $exe }

Write-Output "3/4 Building SANTA.exe..."
$compileArgs = @(
  "build",
  (Join-Path $Root "src\server.ts"),
  "--compile",
  "--outfile", $exe,
  "--windows-hide-console",
  "--windows-icon", $icon,
  "--windows-title", "S.A.N.T.A",
  "--windows-description", "Santa AI desktop assistant",
  "--windows-version", "1.0.0.0",
  "--windows-publisher", "Santa AI"
)
& $Bun @compileArgs
if ($LASTEXITCODE -ne 0) { throw "The app build failed." }
if (-not (Test-Path $exe)) { throw "SANTA.exe was not created." }

$kb = Join-Path $Root "data\knowledge-base.json"
$appKbDir = Join-Path $appDir "data"
if (Test-Path $appKbDir) { Remove-Item -Recurse -Force $appKbDir }
if (Test-Path $kb) {
  New-Item -ItemType Directory -Force -Path $appKbDir | Out-Null
  Copy-Item -Force $kb (Join-Path $appKbDir "knowledge-base.json")
}

Write-Output "4/4 Making the zip package..."
$zip = Join-Path $dist "SANTA-Windows.zip"
if (Test-Path $zip) { Remove-Item -Force $zip }
$zipItems = @(
  $exe,
  (Join-Path $appDir "public"),
  (Join-Path $appDir "scripts")
)
if (Test-Path $appKbDir) { $zipItems += $appKbDir }
Compress-Archive -Path $zipItems -DestinationPath $zip -Force

Write-Output ""
Write-Output "App:  $exe"
Write-Output "Zip:  $zip"

if ($Shortcut) {
  $desktop = [Environment]::GetFolderPath("Desktop")
  $link = Join-Path $desktop "SANTA.lnk"
  $shell = New-Object -ComObject WScript.Shell
  $lnk = $shell.CreateShortcut($link)
  $lnk.TargetPath = $exe
  $lnk.WorkingDirectory = $appDir
  $lnk.IconLocation = "$exe,0"
  $lnk.Description = "Santa AI desktop assistant"
  $lnk.Save()
  Write-Output "Desktop shortcut: $link"
}
