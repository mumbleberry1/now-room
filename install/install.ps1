# 설치와 제거. 기존 설정은 백업하고, 우리 항목만 더하거나 뺀다.
param([string]$Root, [string]$HomeDir = $env:USERPROFILE, [string]$Pc, [switch]$Remove)
$ErrorActionPreference = 'Stop'
$u8 = New-Object Text.UTF8Encoding $false
$mark = 'NowRoom/hook.ps1'
$hook = ($Root -replace '\\', '/') + '/hook.ps1'
function Cmd($s, $e) { 'powershell -NoProfile -ExecutionPolicy Bypass -File "{0}" {1} {2}' -f $hook, $s, $e }
function Prop($o, $n, $v) { if ($o.PSObject.Properties[$n]) { $o.$n = $v } else { $o | Add-Member -NotePropertyName $n -NotePropertyValue $v } }
function Load($p) {
  if (-not (Test-Path -LiteralPath $p)) { return New-Object PSObject }
  $t = [IO.File]::ReadAllText($p, $u8).TrimStart([char]0xFEFF); if (-not $t.Trim()) { return New-Object PSObject }
  $t | ConvertFrom-Json
}
function Store($p, $o) {
  $d = Split-Path -Parent $p; if (-not (Test-Path -LiteralPath $d)) { [void](New-Item -ItemType Directory -Path $d -Force) }
  $t = ConvertTo-Json -InputObject $o -Depth 100
  [void]($t | ConvertFrom-Json)
  if ($t -match '"Count":\s*\d+\s*\}' -and $t -match '"value":\s*\[') { throw '설정 변환 결과가 이상합니다' }
  if ((Test-Path -LiteralPath $p) -and -not (Test-Path -LiteralPath ($p + '.nowroom-backup'))) { Copy-Item -LiteralPath $p -Destination ($p + '.nowroom-backup') -Force }
  [IO.File]::WriteAllText($p, $t, $u8)
}
function Without($list) { @(@($list) | Where-Object { $_ -and ((ConvertTo-Json -InputObject $_ -Depth 100 -Compress) -notlike "*$mark*") }) }
# 클로드·코덱스·제미나이: hooks.이벤트[] = { hooks: [ ... ] }
function Grouped($p, $src, $evs, $extra) {
  if ($Remove -and -not (Test-Path -LiteralPath $p)) { return }
  $o = Load $p
  if (-not $o.PSObject.Properties['hooks'] -or $null -eq $o.hooks) { if ($Remove) { return }; Prop $o 'hooks' (New-Object PSObject) }
  foreach ($k in $evs.Keys) {
    $keep = @(); if ($o.hooks.PSObject.Properties[$k]) { $keep = @(Without $o.hooks.$k) }
    if (-not $Remove) {
      $h = [ordered]@{ type = 'command'; command = (Cmd $src $evs[$k]) }; foreach ($x in $extra.Keys) { $h[$x] = $extra[$x] }
      $keep += [pscustomobject]@{ hooks = @([pscustomobject]$h) }
    }
    if ($keep.Count) { Prop $o.hooks $k ([object[]]$keep) } elseif ($o.hooks.PSObject.Properties[$k]) { $o.hooks.PSObject.Properties.Remove($k) }
  }
  Store $p $o
}
function Named($p) {
  if ($Remove -and -not (Test-Path -LiteralPath $p)) { return }
  $o = Load $p
  if ($o.PSObject.Properties['now-room']) { $o.PSObject.Properties.Remove('now-room') }
  if (-not $Remove) {
    $e1 = [object[]]@([pscustomobject][ordered]@{ type = 'command'; command = (Cmd 'antigravity' 'prompt'); timeout = 15 })
    $e2 = [object[]]@([pscustomobject][ordered]@{ type = 'command'; command = (Cmd 'antigravity' 'stop'); timeout = 15 })
    Prop $o 'now-room' ([pscustomobject][ordered]@{ PreInvocation = $e1; Stop = $e2 })
  }
  Store $p $o
}
$jobs = [ordered]@{
  '클로드 코드'   = { Grouped (Join-Path $HomeDir '.claude/settings.json') 'claude' ([ordered]@{ UserPromptSubmit = 'prompt'; Stop = 'stop' }) @{ async = $true; timeout = 30 } }
  '코덱스'        = { Grouped (Join-Path $HomeDir '.codex/hooks.json') 'codex' ([ordered]@{ UserPromptSubmit = 'prompt'; Stop = 'stop' }) @{ timeout = 30 } }
  '제미나이 CLI'  = { Grouped (Join-Path $HomeDir '.gemini/settings.json') 'gemini' ([ordered]@{ BeforeAgent = 'prompt'; AfterAgent = 'stop' }) @{ name = 'now-room'; timeout = 30000 } }
  '안티그래비티'  = { Named (Join-Path $HomeDir '.gemini/config/hooks.json') }
}
$bad = 0
foreach ($n in $jobs.Keys) {
  try { & $jobs[$n]; Write-Host ("  {0}: {1}" -f $n, $(if ($Remove) { '해제' } else { '연결' })) -ForegroundColor Green }
  catch { $bad++; Write-Host ("  {0}: 설정 파일을 읽지 못해 건드리지 않았습니다. ({1})" -f $n, $_.Exception.Message) -ForegroundColor Yellow }
}
if ($bad) { exit 2 }
