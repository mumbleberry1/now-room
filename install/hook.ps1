# AI에 넣은 프롬프트를 받아 대기함에 적고, 보내는 일은 따로 띄운 창 없는 프로세스에 맡긴다.
param([string]$Src, [string]$Ev)
$ErrorActionPreference = 'Stop'
if ($env:NOWROOM_SKIP) { if ($Src -ne 'claude') { '{}' }; exit 0 } # 방 꾸미기 AI가 쓴 프롬프트는 기록하지 않는다
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
try {
  $in = [Console]::OpenStandardInput(); $ms = New-Object IO.MemoryStream; $in.CopyTo($ms)
  $j = [Text.Encoding]::UTF8.GetString($ms.ToArray()).TrimStart([char]0xFEFF) | ConvertFrom-Json
  $sid = [string]$j.session_id; if (-not $sid) { $sid = [string]$j.conversationId }
  $text = [string]$j.prompt; if ($Src -eq 'antigravity') { $text = [string]$j.lastUserInput }
  # 앱이 앞뒤에 붙이는 안내문은 떼고 사람이 쓴 말만 남긴다
  $text = [regex]::Replace($text, '<system-reminder>[\s\S]*?</system-reminder>', '').Trim()
  $sha = [Security.Cryptography.SHA1]::Create()
  $hash = { param($s) (([BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes([string]$s)))) -replace '-', '').ToLower().Substring(0, 16) }
  $run = & $hash ($Src + $sid)
  $go = $true
  if ($Ev -eq 'prompt') {
    if (-not $text) { $go = $false }
    if ($text -match '^\s*<(task-notification|agent-message|teammate-message|cross-session-message)') { $go = $false } # 하위 에이전트 보고 등은 기록하지 않는다
    if ($Src -eq 'antigravity' -and $go) {
      # 모델을 부를 때마다 실행되므로 첫 호출만 받는다. 하위 에이전트는 AI끼리로 친다.
      if ($j.PSObject.Properties['invocationNum'] -and [int]$j.invocationNum -ne 0) { $go = $false }
    }
  }
  if ($go) {
    $auto = $false
    if ($Ev -eq 'prompt') {
      if ($text -match '^\s*\[인계\]') { $auto = $true }
      if ($Src -ne 'claude' -and $env:CLAUDECODE) { $auto = $true }
      if ($j.PSObject.Properties['rootConversationId'] -and $j.rootConversationId -and $j.rootConversationId -ne $j.conversationId) { $auto = $true }
    }
    $rec = @{ src = $Src; ev = $Ev; run = $run; auto = $auto; at = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds(); text = $(if ($Ev -eq 'prompt') { $text } else { '' }) }
    $q = Join-Path $root 'queue'; if (-not (Test-Path -LiteralPath $q)) { [void](New-Item -ItemType Directory -Path $q) }
    $f = Join-Path $q ('{0}-{1}' -f $rec.at, [Guid]::NewGuid().ToString('N').Substring(0, 6))
    [IO.File]::WriteAllText($f + '.tmp', ($rec | ConvertTo-Json -Compress), (New-Object Text.UTF8Encoding $false))
    [IO.File]::Move($f + '.tmp', $f + '.json')
    if (-not $env:NOWROOM_NOSEND) {
      Start-Process -FilePath 'powershell.exe' -WindowStyle Hidden -ArgumentList ('-NoProfile -ExecutionPolicy Bypass -File "{0}"' -f (Join-Path $root 'send.ps1'))
    }
  }
} catch {
  try { Add-Content -LiteralPath (Join-Path $root 'error.log') -Value ('{0} {1} {2} {3}' -f (Get-Date -Format s), $Src, $Ev, $_.Exception.Message) -Encoding UTF8 } catch { }
}
# 도구마다 받아들이는 응답이 다르다. AI의 동작에는 끼어들지 않는다.
if ($Src -eq 'antigravity' -and $Ev -eq 'stop') { '{"decision":"stop"}' } elseif ($Src -ne 'claude') { '{}' }
exit 0
