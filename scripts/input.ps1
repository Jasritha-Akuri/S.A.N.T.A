param(
  [Parameter(Mandatory = $true)]
  [string]$PayloadBase64
)

$ErrorActionPreference = "Stop"

function Write-Result($obj) {
  $obj | ConvertTo-Json -Compress -Depth 4
}

try {
  $json = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($PayloadBase64))
  $action = $json | ConvertFrom-Json
  if ($null -eq $action -or -not $action.type) {
    throw "No action was given."
  }

  Add-Type -AssemblyName System.Windows.Forms
  Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class SantaInputNative {
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int X, int Y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint dwFlags, uint dx, uint dy, int dwData, UIntPtr dwExtraInfo);
  [DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
  [DllImport("user32.dll", CharSet=CharSet.Ansi)] public static extern short VkKeyScanA(byte ch);
}
"@

  [void][SantaInputNative]::SetProcessDPIAware()
  $vs = [System.Windows.Forms.SystemInformation]::VirtualScreen
  if ($vs.Width -le 0 -or $vs.Height -le 0) {
    throw "No screen was found."
  }

  function Get-Point([object]$nx, [object]$ny) {
    $fx = 500.0
    $fy = 500.0
    if ($null -ne $nx) { $fx = [double]$nx }
    if ($null -ne $ny) { $fy = [double]$ny }
    if ($fx -lt 0) { $fx = 0 }
    if ($fx -gt 1000) { $fx = 1000 }
    if ($fy -lt 0) { $fy = 0 }
    if ($fy -gt 1000) { $fy = 1000 }
    $x = [int][Math]::Round($vs.Left + ($fx / 1000.0) * ($vs.Width - 1))
    $y = [int][Math]::Round($vs.Top + ($fy / 1000.0) * ($vs.Height - 1))
    return @{ X = $x; Y = $y }
  }

  $type = ([string]$action.type).ToLowerInvariant()

  if ($type -eq "click") {
    $pt = Get-Point $action.x $action.y
    [void][SantaInputNative]::SetCursorPos($pt.X, $pt.Y)
    Start-Sleep -Milliseconds 90

    $btn = "left"
    if ($action.button) { $btn = ([string]$action.button).ToLowerInvariant() }
    $cnt = 1
    if ($action.count) { $cnt = [int]$action.count }
    if ($cnt -lt 1) { $cnt = 1 }
    if ($cnt -gt 2) { $cnt = 2 }

    if ($btn -eq "right") {
      $down = 0x0008
      $up = 0x0010
    } else {
      $down = 0x0002
      $up = 0x0004
    }

    for ($i = 0; $i -lt $cnt; $i++) {
      [SantaInputNative]::mouse_event($down, 0, 0, 0, [UIntPtr]::Zero)
      Start-Sleep -Milliseconds 40
      [SantaInputNative]::mouse_event($up, 0, 0, 0, [UIntPtr]::Zero)
      if ($i -lt ($cnt - 1)) { Start-Sleep -Milliseconds 100 }
    }

    Write-Result @{ ok = $true }
    exit 0
  }

  if ($type -eq "type") {
    $text = [string]$action.text
    if ([string]::IsNullOrEmpty($text)) { throw "No text was given." }
    Set-Clipboard -Value $text
    Start-Sleep -Milliseconds 150
    [System.Windows.Forms.SendKeys]::SendWait("^v")
    Start-Sleep -Milliseconds 250
    Write-Result @{ ok = $true }
    exit 0
  }

  if ($type -eq "key") {
    $combo = [string]$action.keys
    if (-not $combo) { $combo = [string]$action.key }
    if ([string]::IsNullOrWhiteSpace($combo)) { throw "No key was given." }

    $tokens = @()
    foreach ($raw in ($combo -split "\+")) {
      $t = ($raw.Trim() -replace "[\s_-]+", "").ToUpperInvariant()
      if ($t) { $tokens += $t }
    }
    if ($tokens.Count -eq 0) { throw "No key was given." }

    $mods = @{
      "CTRL" = 0x11; "CONTROL" = 0x11
      "ALT" = 0x12
      "SHIFT" = 0x10
      "WIN" = 0x5B; "WINDOWS" = 0x5B; "CMD" = 0x5B; "META" = 0x5B; "SUPER" = 0x5B
    }
    $named = @{
      "ENTER" = 0x0D; "RETURN" = 0x0D
      "TAB" = 0x09
      "ESC" = 0x1B; "ESCAPE" = 0x1B
      "BACKSPACE" = 0x08; "BACK" = 0x08; "BKSP" = 0x08
      "DELETE" = 0x2E; "DEL" = 0x2E
      "INSERT" = 0x2D; "INS" = 0x2D
      "SPACE" = 0x20
      "UP" = 0x26; "ARROWUP" = 0x26
      "DOWN" = 0x28; "ARROWDOWN" = 0x28
      "LEFT" = 0x25; "ARROWLEFT" = 0x25
      "RIGHT" = 0x27; "ARROWRIGHT" = 0x27
      "HOME" = 0x24; "END" = 0x23
      "PAGEUP" = 0x21; "PGUP" = 0x21
      "PAGEDOWN" = 0x22; "PGDN" = 0x22
      "CAPSLOCK" = 0x14
      "PRINTSCREEN" = 0x2C; "PRTSC" = 0x2C
      "PAUSE" = 0x13
      "VOLUMEUP" = 0xAF; "VOLUMEDOWN" = 0xAE; "VOLUMEMUTE" = 0xAD
      "MEDIAPLAYPAUSE" = 0xB3; "PLAYPAUSE" = 0xB3
      "MEDIANEXT" = 0xB0; "NEXTTRACK" = 0xB0
      "MEDIAPREV" = 0xB1; "PREVIOLUSTRACK" = 0xB1; "PREVIOUSTRACK" = 0xB1
      "MEDIASTOP" = 0xB2
      "BROWSERBACK" = 0xA6; "BROWSERFORWARD" = 0xA7
      "BROWSERREFRESH" = 0xA8; "BROWSERHOME" = 0xAC
    }
    for ($i = 1; $i -le 24; $i++) { $named["F$i"] = 0x6F + $i }

    $modVks = @()
    $keyVk = 0
    $needShift = $false
    foreach ($t in $tokens) {
      if ($mods.ContainsKey($t)) {
        $modVks += [byte]$mods[$t]
        continue
      }
      if ($named.ContainsKey($t)) {
        $keyVk = [byte]$named[$t]
        continue
      }
      if ($t.Length -eq 1) {
        $code = [SantaInputNative]::VkKeyScanA([byte][char]$t)
        if ($code -eq -1) { throw "Unknown key: $t" }
        $keyVk = [byte]($code -band 0xFF)
        if (($code -shr 8) -band 1) { $needShift = $true }
        continue
      }
      throw "Unknown key: $t"
    }
    if ($keyVk -eq 0) { throw "No main key was found in '$combo'." }

    $extended = @(0x21, 0x22, 0x23, 0x24, 0x25, 0x26, 0x27, 0x28, 0x2D, 0x2E)
    $flags = 0
    if ($extended -contains $keyVk) { $flags = 1 }

    try {
      foreach ($mv in $modVks) {
        [SantaInputNative]::keybd_event($mv, 0, 0, [UIntPtr]::Zero)
      }
      if ($needShift) {
        [SantaInputNative]::keybd_event(0x10, 0, 0, [UIntPtr]::Zero)
      }
      Start-Sleep -Milliseconds 45
      [SantaInputNative]::keybd_event($keyVk, 0, [uint32]$flags, [UIntPtr]::Zero)
      Start-Sleep -Milliseconds 40
      [SantaInputNative]::keybd_event($keyVk, 0, [uint32](2 -bor $flags), [UIntPtr]::Zero)
    } finally {
      if ($needShift) {
        [SantaInputNative]::keybd_event(0x10, 0, 2, [UIntPtr]::Zero)
      }
      for ($j = $modVks.Count - 1; $j -ge 0; $j--) {
        [SantaInputNative]::keybd_event($modVks[$j], 0, 2, [UIntPtr]::Zero)
      }
    }

    Write-Result @{ ok = $true }
    exit 0
  }

  if ($type -eq "scroll") {
    $pt = Get-Point $action.x $action.y
    [void][SantaInputNative]::SetCursorPos($pt.X, $pt.Y)
    Start-Sleep -Milliseconds 80

    $dir = "down"
    if ($action.direction) { $dir = ([string]$action.direction).ToLowerInvariant() }
    $amount = 3
    if ($action.amount) { $amount = [int][Math]::Abs([double]$action.amount) }
    if ($amount -lt 1) { $amount = 1 }
    if ($amount -gt 15) { $amount = 15 }

    $delta = -120
    if ($dir -eq "up") { $delta = 120 }

    for ($i = 0; $i -lt $amount; $i++) {
      [SantaInputNative]::mouse_event(0x0800, 0, 0, $delta, [UIntPtr]::Zero)
      Start-Sleep -Milliseconds 60
    }

    Write-Result @{ ok = $true }
    exit 0
  }

  if ($type -eq "open") {
    $target = [string]$action.target
    if ([string]::IsNullOrWhiteSpace($target)) { throw "No app or link was given." }
    Start-Process -FilePath $target
    Write-Result @{ ok = $true }
    exit 0
  }

  throw "Unsupported action: $type"
} catch {
  Write-Result @{ ok = $false; error = $_.Exception.Message }
  exit 1
}
