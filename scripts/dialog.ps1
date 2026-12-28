param(
  [Parameter(Mandatory = $true)]
  [string]$MessageBase64,
  [string]$Title = "S.A.N.T.A"
)

try {
  Add-Type -AssemblyName System.Windows.Forms
  $text = [Text.Encoding]::Unicode.GetString([Convert]::FromBase64String($MessageBase64))
  [void][System.Windows.Forms.MessageBox]::Show(
    $text,
    $Title,
    [System.Windows.Forms.MessageBoxButtons]::OK,
    [System.Windows.Forms.MessageBoxIcon]::Warning
  )
  exit 0
} catch {
  exit 1
}
