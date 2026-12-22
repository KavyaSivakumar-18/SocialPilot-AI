# Securely stores GEMINI_API_KEY in server/.env without displaying it on screen or in logs.
# Usage (from project root):
#   powershell -ExecutionPolicy Bypass -File .\server\scripts\set-gemini-key.ps1

$ErrorActionPreference = 'Stop'

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$serverDir = Split-Path -Parent $scriptDir
$envPath = Join-Path $serverDir '.env'

if (-not (Test-Path $envPath)) {
  Write-Host 'ERROR: server/.env not found.' -ForegroundColor Red
  exit 1
}

Write-Host ''
Write-Host 'SocialPilot AI - Secure Gemini API Key Setup' -ForegroundColor Cyan
Write-Host 'Your input is masked and will NOT be printed, logged, or sent to chat.' -ForegroundColor Gray
Write-Host ''

$secure = Read-Host 'Paste your GEMINI_API_KEY and press Enter' -AsSecureString
$bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
$plain = ''

try {
  $plain = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
  if ([string]::IsNullOrWhiteSpace($plain)) {
    Write-Host 'ERROR: No key entered. server/.env was not modified.' -ForegroundColor Red
    exit 1
  }
  $plain = $plain.Trim()

  $content = Get-Content -Path $envPath -Raw
  if ($content -match '(?m)^GEMINI_API_KEY=.*$') {
    $safeReplacement = "GEMINI_API_KEY=$($plain.Replace('$', '$$'))"
    $updated = [regex]::Replace($content, '(?m)^GEMINI_API_KEY=.*$', $safeReplacement)
  } else {
    $separator = if ($content.EndsWith("`n")) { '' } else { "`r`n" }
    $updated = $content + $separator + "GEMINI_API_KEY=$plain`r`n"
  }

  $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
  [System.IO.File]::WriteAllText($envPath, $updated, $utf8NoBom)

  Write-Host ''
  Write-Host 'SUCCESS: GEMINI_API_KEY saved securely to server/.env.' -ForegroundColor Green
  Write-Host 'All other environment variables were preserved.' -ForegroundColor Green
  Write-Host "Key length recorded: $($plain.Length) characters (value hidden)." -ForegroundColor Gray
  Write-Host 'Return to chat and reply "done" to restart the backend and run all live Gemini & Imagen tests.' -ForegroundColor Cyan
}
finally {
  if ($bstr -ne [IntPtr]::Zero) {
    [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
  }
  $plain = $null
  $updated = $null
  $content = $null
}
