# 대기함에 쌓인 기록을 가림 처리해서 사이트로 보낸다. 실패하면 남겨 두고 다음 번에 다시 보낸다.
param([switch]$Test)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$ProgressPreference = 'SilentlyContinue'
$u8 = New-Object Text.UTF8Encoding $false

function Hide-Secret([string]$s) {
  $m = '●●●●'
  $s = [regex]::Replace($s, '-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(-----END [A-Z ]*PRIVATE KEY-----|$)', $m)
  $s = [regex]::Replace($s, '\b(sk-[A-Za-z0-9_\-]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_\-]{30,}|xox[abprs]-[A-Za-z0-9\-]{10,}|tskey-[A-Za-z0-9\-]{10,}|eyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]*)', $m)
  $s = [regex]::Replace($s, '(?<!\d)\d{6}\s?-\s?[1-8]\d{6}(?!\d)', $m)
  $s = [regex]::Replace($s, '(?<!\d)\d{4}[- ]\d{4}[- ]\d{4}[- ]\d{3,4}(?!\d)', $m)
  # 비밀번호: 뒤에 오는 값. 조사(는/은/이/가)와 콜론을 허용하고 영문·숫자·기호로 된 값만 가린다.
  $s = [regex]::Replace($s, '(?i)((?:비밀\s?번호|비번|패스워드|암호|인증\s?번호|인증\s?코드|초대\s?코드|password|passwd|passcode|\bpw|\bpin|api[ _-]?key|secret|token)\s*(?:은|는|이|가|을|를)?\s*[:=]?\s*["''`]?)(?=[^\s"''`]*[0-9!@#$%^&*])([A-Za-z0-9!@#$%^&*()_+\-=\[\]{};:.,?/\\|~]{4,})', ('${1}' + $m))
  # 계좌번호: 은행·계좌라는 말 뒤 30자 안의 숫자, 또는 전화번호가 아닌 3~4토막 숫자
  $s = [regex]::Replace($s, '((?:계좌|은행|뱅크|농협|신협|수협|새마을금고|우체국)[^\d\n]{0,30})(\d[\d\- ]{8,18}\d)', ('${1}' + $m))
  $s = [regex]::Replace($s, '(?<![\d\-])(?!0\d{1,2}-)(?!(?:19|20)\d{2}-)(?!\d{3}-\d{2}-\d{5}(?![\d\-]))\d{2,6}-\d{2,6}-\d{4,7}(?:-\d{1,3})?(?![\d\-])', $m)
  $s
}
if ($Test) { [Console]::OutputEncoding = $u8; $x = New-Object IO.StreamReader([Console]::OpenStandardInput(), $u8); while ($null -ne ($l = $x.ReadLine())) { Hide-Secret $l }; exit 0 }

. (Join-Path $root 'common.ps1')

# 방 꾸미기 AI를 맡은 PC에서 일꾼이 꺼져 있으면 다시 켠다. ai.restart 파일이 있으면 새 버전으로 바꿔 켠다.
function Start-RoomAi {
  $key = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
  if (-not (Get-ItemProperty -Path $key -Name 'NowRoomAi' -ErrorAction SilentlyContinue)) { return }
  $again = Join-Path $root 'ai.restart'; $stopFile = Join-Path $root 'ai.stop'; $swap = Test-Path -LiteralPath $again
  $one = New-Object Threading.Mutex($false, 'NowRoomAiStart'); $ok = $false
  try { $ok = $one.WaitOne(0) } catch [Threading.AbandonedMutexException] { $ok = $true }
  if (-not $ok) { return }
  try {
    if ($swap) { [IO.File]::WriteAllText($stopFile, '') }
    $m = New-Object Threading.Mutex($false, 'NowRoomAi'); $free = $false
    try { $free = $m.WaitOne($(if ($swap) { 200000 } else { 0 })) } catch [Threading.AbandonedMutexException] { $free = $true }
    if ($free) { $m.ReleaseMutex() }
    $m.Dispose()
    if ($swap) { Remove-Item -LiteralPath $stopFile, $again -Force -ErrorAction SilentlyContinue }
    if ($free) { Start-Process -FilePath 'powershell.exe' -WindowStyle Hidden -ArgumentList ('-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "{0}"' -f (Join-Path $root 'room-ai.ps1')); Start-Sleep -Seconds 3 }
  } finally { $one.ReleaseMutex() }
}

$lock = New-Object Threading.Mutex($false, 'NowRoomSend'); $held = $false
try {
  try { $held = $lock.WaitOne(60000) } catch [Threading.AbandonedMutexException] { $held = $true }
  if (-not $held) { exit 0 }
  $files = @(Get-ChildItem -LiteralPath (Join-Path $root 'queue') -Filter '*.json' | Sort-Object Name)
  if (-not $files.Count) { return }
  $s = Get-Session; $again = $true
  for ($i = 0; $i -lt $files.Count; $i++) {
    $f = $files[$i]; $e = [IO.File]::ReadAllText($f.FullName, $u8) | ConvertFrom-Json
    $up = @{}
    if ($e.ev -eq 'prompt') {
      $t = Hide-Secret ([string]$e.text); if ($t.Length -gt 200000) { $t = $t.Substring(0, 200000) }
      $day = [DateTimeOffset]::FromUnixTimeMilliseconds([long]$e.at).ToOffset([TimeSpan]::FromHours(9)).ToString('yyyy-MM-dd')
      $x = @{ uid = $s.uid; name = '상현'; me = $true; src = $e.src; pc = $cfg.pc; text = $t; at = [long]$e.at }
      if ($e.auto) { $x.auto = $true }
      else { $up['me/last'] = @{ src = $e.src; pc = $cfg.pc; text = $t.Substring(0, [Math]::Min(120, $t.Length)); at = [long]$e.at } }
      $up["log/$day/$($f.BaseName)"] = $x; $up["days/$day"] = $true; $up["me/run/$($e.run)"] = [long]$e.at
    } else { $up["me/run/$($e.run)"] = $null }
    try {
      [void](Invoke-Json 'PATCH' "$($cfg.db)/.json?auth=$($s.token)&print=silent" ($up | ConvertTo-Json -Depth 6 -Compress))
      Remove-Item -LiteralPath $f.FullName -Force
    } catch {
      $code = 0; if ($_.Exception.Response) { $code = [int]$_.Exception.Response.StatusCode }
      if ($code -eq 401 -and $again) { $again = $false; $s = New-Session; $i--; continue }
      if ($code -eq 400) { Move-Item -LiteralPath $f.FullName -Destination ($f.FullName + '.bad') -Force; continue }
      throw
    }
  }
} catch {
  try { Add-Content -LiteralPath (Join-Path $root 'error.log') -Value ('{0} send {1}' -f (Get-Date -Format s), ($_.Exception.Message -replace '(auth|key)=[^&\s]+', '$1=...')) -Encoding UTF8 } catch { }
  $script:failed = 1
} finally {
  if ($held) { $lock.ReleaseMutex() }
  if ($env:ComSpec) { try { Start-RoomAi } catch { } }
}
if ($script:failed) { exit 1 }
