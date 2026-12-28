param(
  [Parameter(Mandatory = $true)]
  [ValidateSet("minimize", "restore")]
  [string]$Action,
  [string]$Title = "S.A.N.T.A Control"
)

$ErrorActionPreference = "Stop"

function Write-Result($obj) {
  $obj | ConvertTo-Json -Compress -Depth 4
}

try {
  Add-Type @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class SantaWindowNative {
  public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc cb, IntPtr lParam);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder sb, int max);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int cmd);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr hWnd);
  public static IntPtr FindWindowContaining(string part) {
    IntPtr found = IntPtr.Zero;
    EnumWindows(delegate(IntPtr h, IntPtr l) {
      if (!IsWindowVisible(h)) return true;
      StringBuilder sb = new StringBuilder(512);
      GetWindowText(h, sb, sb.Capacity);
      if (sb.ToString().IndexOf(part, StringComparison.OrdinalIgnoreCase) >= 0) {
        found = h;
        return false;
      }
      return true;
    }, IntPtr.Zero);
    return found;
  }
}
"@

  $h = [SantaWindowNative]::FindWindowContaining($Title)
  if ($h -eq [IntPtr]::Zero) {
    Write-Result @{ ok = $true; found = $false }
    exit 0
  }

  if ($Action -eq "minimize") {
    [void][SantaWindowNative]::ShowWindow($h, 6)
  } else {
    [void][SantaWindowNative]::ShowWindow($h, 9)
    Start-Sleep -Milliseconds 80
    [void][SantaWindowNative]::BringWindowToTop($h)
    [void][SantaWindowNative]::SetForegroundWindow($h)
  }

  Write-Result @{ ok = $true; found = $true }
  exit 0
} catch {
  Write-Result @{ ok = $false; error = $_.Exception.Message }
  exit 1
}
