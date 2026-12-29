# 사이트와 주고받는 공통 부분. send.ps1과 room-ai.ps1이 불러 쓴다.
function Invoke-Json([string]$method, [string]$url, $body, [string]$type = 'application/json; charset=utf-8') {
  $a = @{ Method = $method; Uri = $url; TimeoutSec = 20; UseBasicParsing = $true }
  if ($null -ne $body) { $a.ContentType = $type; $a.Body = $u8.GetBytes($body) }
  $r = Invoke-WebRequest @a
  $ms = $r.RawContentStream; $t = $u8.GetString($ms.ToArray()); if ($t) { $t | ConvertFrom-Json }
}
$cfg = [IO.File]::ReadAllText((Join-Path $root 'config.json'), $u8) | ConvertFrom-Json
$sess = Join-Path $root 'session.json'
$idp = $(if ($env:NOWROOM_IDP) { $env:NOWROOM_IDP } else { 'https://identitytoolkit.googleapis.com' })
$sts = $(if ($env:NOWROOM_IDP) { $env:NOWROOM_IDP } else { 'https://securetoken.googleapis.com' })
function Save-Session($o) { [IO.File]::WriteAllText($sess, ($o | ConvertTo-Json -Compress), $u8); $o }
function New-Session {
  $r = Invoke-Json 'POST' "$idp/v1/accounts:signUp?key=$($cfg.api)" '{"returnSecureToken":true}'
  [void](Invoke-Json 'PUT' "$($cfg.db)/owners/$($r.localId).json?auth=$($r.idToken)" (@{ key = $cfg.key } | ConvertTo-Json -Compress))
  Save-Session @{ uid = $r.localId; token = $r.idToken; refresh = $r.refreshToken; until = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds() + 3300 }
}
function Get-Session {
  if (-not (Test-Path -LiteralPath $sess)) { return New-Session }
  $s = [IO.File]::ReadAllText($sess, $u8) | ConvertFrom-Json
  if ([long]$s.until -gt [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()) { return $s }
  try { $r = Invoke-Json 'POST' "$sts/v1/token?key=$($cfg.api)" "grant_type=refresh_token&refresh_token=$([Uri]::EscapeDataString($s.refresh))" 'application/x-www-form-urlencoded' }
  catch { if ($_.Exception.Response -and [int]$_.Exception.Response.StatusCode -eq 400) { return New-Session } throw }
  Save-Session @{ uid = $r.user_id; token = $r.id_token; refresh = $r.refresh_token; until = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds() + 3300 }
}

