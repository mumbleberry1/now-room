# 방 안의 부탁을 받아 AI에게 그림 데이터를 받아 오는 일꾼. 항상 켜진 PC 한 대에서만 돌린다.
# AI에게는 도구를 하나도 주지 않는다. 답은 아래에서 정해진 값만 골라 쓴다.
param([switch]$Once)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$ProgressPreference = 'SilentlyContinue'
$u8 = New-Object Text.UTF8Encoding $false
. (Join-Path $root 'common.ps1')
$guide = [IO.File]::ReadAllText((Join-Path $root 'room-ai.txt'), $u8).TrimStart([char]0xFEFF)
$work = Join-Path $root 'ai'; if (-not (Test-Path -LiteralPath $work)) { [void](New-Item -ItemType Directory -Path $work) }
$ver = [int]([IO.File]::ReadAllText((Join-Path $root 'VERSION')).Trim())
[IO.File]::WriteAllText((Join-Path $work 'guide.txt'), $guide, $u8)
function Now { [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() }
function Note($m) { try { Add-Content -LiteralPath (Join-Path $root 'error.log') -Value ('{0} room-ai {1}' -f (Get-Date -Format s), ($m -replace '(auth|key)=[^&\s]+', '$1=...')) -Encoding UTF8 } catch { } }
function Props($o) { if ($null -eq $o) { @() } else { @($o.PSObject.Properties | Where-Object { $_.MemberType -eq 'NoteProperty' }) } }

# ---- 일꾼 둘: 클로드는 켜 둔 채로 계속 말을 걸고, 코덱스는 부탁마다 짧게 돌린다. 둘 다 도구 없이 글만 답한다.
function Find-Exe($name, $extra) {
  $c = @(Get-Command $name -CommandType Application -ErrorAction SilentlyContinue | Where-Object { $_.Path -match '\.(exe|cmd)$' -or -not $env:ComSpec } | Sort-Object { if ($_.Path -like '*.exe') { 0 } else { 1 } })
  if ($c.Count) { return $c[0].Path }
  foreach ($p in $extra) { if ($p -and (Test-Path -LiteralPath $p)) { return $p } }
  $null
}
function Start-Tool($path, $arguments) {
  $i = New-Object Diagnostics.ProcessStartInfo
  if ($path -like '*.cmd') { $i.FileName = $env:ComSpec; $i.Arguments = '/d /c call "' + $path + '" ' + $arguments } else { $i.FileName = $path; $i.Arguments = $arguments }
  $i.WorkingDirectory = $work; $i.UseShellExecute = $false; $i.CreateNoWindow = $true
  $i.RedirectStandardInput = $true; $i.RedirectStandardOutput = $true; $i.RedirectStandardError = $true; $i.StandardOutputEncoding = $u8; $i.StandardErrorEncoding = $u8
  $i.EnvironmentVariables['NOWROOM_SKIP'] = '1'; $i.EnvironmentVariables['MAX_THINKING_TOKENS'] = '0'; $i.EnvironmentVariables['CLAUDE_CODE_DISABLE_AUTO_MEMORY'] = '1'
  $p = [Diagnostics.Process]::Start($i)
  @{ p = $p; err = $p.StandardError.ReadToEndAsync(); line = $p.StandardOutput.ReadLineAsync() }
}
function Send-Text($run, [string]$t, [bool]$close) { $b = $u8.GetBytes($t); $o = $run.p.StandardInput.BaseStream; $o.Write($b, 0, $b.Length); $o.Flush(); if ($close) { $run.p.StandardInput.Close() } }
function Stop-Tool($run) { if (-not $run) { return }; try { if (-not $run.p.HasExited) { if ($env:ComSpec) { & taskkill.exe /T /F /PID $run.p.Id 2>&1 | Out-Null } else { $run.p.Kill() } } } catch { } }
function Open-Claude($g) {
  $g.turns = 0
  $g.run = Start-Tool $g.path '-p --input-format stream-json --output-format stream-json --verbose --tools "" --strict-mcp-config --disallowedTools "mcp__*" --disable-slash-commands --setting-sources project --no-session-persistence --model haiku --system-prompt-file guide.txt'
}
function Give($g, $job, [string]$msg) {
  $g.job = $job; $g.text = ''; $g.since = Now
  if ($g.kind -eq 'claude') {
    if (-not $g.run -or $g.run.p.HasExited -or $g.turns -ge 12) { Stop-Tool $g.run; Open-Claude $g }
    $g.turns++; Send-Text $g.run ((@{ type = 'user'; message = @{ role = 'user'; content = $msg } } | ConvertTo-Json -Depth 5 -Compress) + "`n") $false
  } else {
    $safe = 'exec --ignore-user-config --ephemeral --skip-git-repo-check --json -s read-only --disable shell_tool --disable hooks --disable apps --disable plugins '
    $g.run = Start-Tool $g.path ($safe + $(if ($g.level -eq 0) { '-m gpt-6-luna --effort low --web-search disabled -' } else { '-c model_reasoning_effort=low -c web_search=disabled -' }))
    Send-Text $g.run ($guide + "`n`n" + $msg) $true
  }
}
# 돌려줄 것: $null 아직, @{ok;text} 끝남
function Look($g) {
  while ($g.run.line.IsCompleted) {
    $l = $g.run.line.Result
    if ($null -eq $l) {
      if ($g.kind -eq 'codex' -and $g.text) { return @{ ok = $true; text = $g.text } }
      $e = ''; if ($g.run.err.Wait(1500)) { $e = $g.run.err.Result }
      return @{ ok = $false; text = ($g.kind + ' 꺼짐: ' + $e.Trim()) }
    }
    $g.run.line = $g.run.p.StandardOutput.ReadLineAsync()
    if ($g.kind -eq 'claude') {
      if ($l -notmatch '"type":"result"') { continue }
      $r = $l | ConvertFrom-Json; if ($r.type -ne 'result') { continue }
      return @{ ok = (-not $r.is_error); text = [string]$r.result }
    }
    if ($l -notlike '{*') { continue }
    $r = $l | ConvertFrom-Json
    if ($r.type -in 'turn.failed', 'error' -and $r.type -eq 'turn.failed') { return @{ ok = $false; text = 'codex: ' + [string]$r.error.message } }
    if ($r.type -like 'item.*') {
      if ($r.item.type -eq 'agent_message') { if ($r.type -eq 'item.completed') { $g.text = [string]$r.item.text } }
      elseif ($r.item.type -notin 'reasoning', 'error') { return @{ ok = $false; text = 'codex가 도구를 쓰려 해서 멈췄습니다: ' + $r.item.type } }
    }
    if ($r.type -eq 'turn.completed') { return @{ ok = [bool]$g.text; text = $g.text } }
  }
  $null
}
function Read-Answer([string]$t) {
  $a = $t.IndexOf('{'); $z = $t.LastIndexOf('}'); if ($a -lt 0 -or $z -le $a) { throw ('답이 JSON이 아닙니다: ' + $t.Trim().Substring(0, [Math]::Min(120, $t.Trim().Length))) }
  # 색표의 h와 H를 윈도우가 같은 이름으로 여기므로, 읽기 전에 글자 하나로 된 색표를 문자열로 바꾼다
  $j = [regex]::Replace($t.Substring($a, $z - $a + 1), '"pal"\s*:\s*\{([^{}]*)\}', { param($m) '"pal":"' + ((@([regex]::Matches($m.Groups[1].Value, '"([a-zA-Z0-9])"\s*:\s*"(#[0-9a-fA-F]{6})"') | ForEach-Object { $_.Groups[1].Value + $_.Groups[2].Value.ToLower() })) -join ',') + '"' })
  $j | ConvertFrom-Json
}

$things = 'sofa wall floor rug bed desk table mat door frame curtain plant shelf monitor bedframe'.Split(' ')
$acts = 'dance jump stretch putt sweep water look read tv eat sit wave work sleep hug high talk pillow stand stop smile cry angry love'.Split(' ')
function Num($v, $lo, $hi, $def) { $n = 0.0; if ([double]::TryParse([string]$v, [Globalization.NumberStyles]::Float, [Globalization.CultureInfo]::InvariantCulture, [ref]$n)) { [int][Math]::Max($lo, [Math]::Min($hi, $n)) } else { $def } }
function Art($o, $w, $h) {
  $rows = @($o.rows | Where-Object { $null -ne $_ } | ForEach-Object { ([string]$_) -creplace '[^a-zA-Z0-9.]', '.' } | Select-Object -First $h | ForEach-Object { $_.Substring(0, [Math]::Min($w, $_.Length)) })
  $pal = @([regex]::Matches([string]$o.pal, '([a-zA-Z0-9])(#[0-9a-f]{6})') | Select-Object -First 40 | ForEach-Object { $_.Value })
  $px = $rows -join '/'
  if ($rows.Count -and $pal.Count -and $px.Length -le 3200) { @{ px = $px; pal = ($pal -join ',') } } else { $null }
}
function To-Patch($ops, $names) {
  $p = @{}; $n = 0
  foreach ($o in @($ops)) {
    if ($null -eq $o -or ++$n -gt 30) { continue }
    $t = [string]$o.t; $v = [string]$o.v; $hex = $v.ToLower() -match '^#[0-9a-f]{6}$'; $ok = $things -ccontains $t
    switch ([string]$o.op) {
      'color' { if ($ok -and $hex) { $p["room/c/$t"] = $v.ToLower() } }
      'hide' { if ($ok -and $t -notin 'wall', 'floor', 'curtain') { $p["room/hide/$t"] = $true } }
      'show' { if ($ok) { $p["room/hide/$t"] = $null } }
      'move' { if ($ok -and $t -notin 'wall', 'floor', 'curtain') { $p["room/move/$t"] = @{ x = (Num $o.x -300 300 0); y = (Num $o.y -150 150 0) } } }
      'tv' { $p['room/tv'] = ($v -eq 'True') }
      'light' { $p['room/light'] = $(if ($v -eq 'off') { 'off' } else { $null }) }
      'sky' { $p['room/sky'] = $(if ($v -in 'day', 'night') { $v } else { $null }) }
      'weather' { $p['room/weather'] = $(if ($v -in 'snow', 'rain', 'petal', 'heart', 'confetti') { $v } else { $null }) }
      'wear' { $w = $names[[string]$o.who]; if ($w -and $hex -and [string]$o.part -in 'shirt', 'hair') { $p["room/wear/$w/$($o.part)"] = $v.ToLower() } }
      'do' { $w = $names[[string]$o.who]; if ($w -and $acts -ccontains $v) { $x = @{ act = $v; at = (Now); sec = (Num $o.sec 5 7200 45) }; if ($null -ne $o.x -and $null -ne $o.y) { $x.x = (Num $o.x 10 310 150); $x.y = (Num $o.y 100 195 150) }; $p["room/do/$w"] = $x } }
      'pattern' { if ($t -cin 'wall', 'floor', 'rug', 'bed', 'sofa') { $p["room/pat/$t"] = (Art $o 48 48) } }
      'view' { $p['room/view'] = (Art $o 56 40) }
      'picture' { $p['room/picture'] = (Art $o 44 32) }
      'gear' { $w = $names[[string]$o.who]; $slot = [string]$o.slot; if ($w -and $slot -cin 'head', 'body', 'hand') { $z = $(if ($slot -eq 'head') { Art $o 22 34 } elseif ($slot -eq 'body') { Art $o 18 17 } else { Art $o 12 16 }); if ($z) { $gn = ([string]$o.name).Trim(); if (-not $gn) { $gn = '옷' }; $z.name = $gn.Substring(0, [Math]::Min(20, $gn.Length)) }; $p["room/gear/$w/$slot"] = $z } }
      'remove' { if ([string]$o.id -cmatch '^[a-z0-9_-]{1,40}$') { $p["room/items/$($o.id)"] = $null } }
      'item' {
        $z = Art $o 64 48
        if ([string]$o.id -cmatch '^[a-z0-9_-]{1,40}$' -and $z) {
          $nm = ([string]$o.name).Trim(); if (-not $nm) { $nm = '물건' }
          $z.name = $nm.Substring(0, [Math]::Min(20, $nm.Length)); $z.x = (Num $o.x 0 320 160); $z.y = (Num $o.y 10 200 170); $z.s = (Num $o.s 1 3 1); $z.at = (Now)
          $z.act = $(if ([string]$o.act -in 'still', 'bob', 'sway', 'wander') { [string]$o.act } else { 'still' }); $p["room/items/$($o.id)"] = $z
        }
      }
    }
  }
  $p
}
function Patch($s, $up) { [void](Invoke-Json 'PATCH' "$($cfg.db)/.json?auth=$($s.token)&print=silent" ($up | ConvertTo-Json -Depth 6 -Compress)) }

$lock = New-Object Threading.Mutex($false, 'NowRoomAi'); try { if (-not $lock.WaitOne(15000)) { exit 0 } } catch [Threading.AbandonedMutexException] { }
$me = $MyInvocation.MyCommand.Path; $born = (Get-Item -LiteralPath $me).LastWriteTimeUtc
$cl = $(if ($env:NOWROOM_CLAUDE) { $env:NOWROOM_CLAUDE } else { Find-Exe 'claude' @((Join-Path ([string]$env:USERPROFILE) '.local\bin\claude.exe')) })
$cx = $(if ($env:NOWROOM_CODEX) { $env:NOWROOM_CODEX } else { Find-Exe 'codex' @((Join-Path ([string]$env:APPDATA) 'npm\codex.cmd')) })
$team = New-Object Collections.ArrayList
if ($cl) { [void]$team.Add(@{ kind = 'claude'; label = '클로드'; path = $cl; bad = 0; off = [long]0; level = 0 }) }
if ($cx) { [void]$team.Add(@{ kind = 'codex'; label = '코덱스'; path = $cx; bad = 0; off = [long]0; level = 0 }) } elseif ($cl) { [void]$team.Add(@{ kind = 'claude'; label = '클로드2'; path = $cl; bad = 0; off = [long]0; level = 0 }) }
foreach ($g in $team) { if ($g.kind -eq 'claude') { try { Open-Claude $g } catch { Note $_.Exception.Message } } }
$info = 'v' + $ver + ' ' + $(if ($team.Count) { (@($team | ForEach-Object { $_.label }) -join ' + ') } else { '클로드와 코덱스를 찾지 못함' })

function Finish($s, $job, $say, $up) {
  $t = Now; foreach ($k in $job.keys) { $up["asks/$k"] = $null }; $up['me/ai'] = $t
  if ($say) {
    $day = [DateTimeOffset]::FromUnixTimeMilliseconds($t).ToOffset([TimeSpan]::FromHours(9)).ToString('yyyy-MM-dd')
    $up["log/$day/$t-room"] = @{ uid = $s.uid; name = '방'; src = 'say'; text = $say.Substring(0, [Math]::Min(200, $say.Length)); at = $t }; $up["days/$day"] = $true
  }
  Patch $s $up
}
function Brief($s, $job, $others) {
  $room = Invoke-Json 'GET' "$($cfg.db)/room.json?auth=$($s.token)" $null; $names = @{ '상현' = 'me' }
  foreach ($u in (Props (Invoke-Json 'GET' "$($cfg.db)/presence.json?auth=$($s.token)" $null))) { foreach ($tab in (Props $u.Value)) { if (-not $tab.Value.me) { $names[[string]$tab.Value.name] = $u.Name } } }
  foreach ($e in $job.asks) { $n = [string]$e.name; if ($n -and -not $names.ContainsKey($n)) { $names[$n] = [string]$e.uid } }
  $today = [DateTimeOffset]::UtcNow.ToOffset([TimeSpan]::FromHours(9)).ToString('yyyy-MM-dd')
  $talk = @(Props (Invoke-Json 'GET' "$($cfg.db)/log/$today.json?orderBy=%22%24key%22&limitToLast=30&auth=$($s.token)" $null) | Where-Object { $_.Value.src -eq 'say' } | Sort-Object { [long]$_.Value.at } | Select-Object -Last 10 | ForEach-Object { '{0}: {1}' -f $_.Value.name, $_.Value.text })
  $items = @(Props $room.items | ForEach-Object { '{0} ({1}) x{2} y{3}' -f $_.Name, $_.Value.name, $_.Value.x, $_.Value.y })
  $gear = @(foreach ($w in (Props $room.gear)) { foreach ($g in (Props $w.Value)) { '{0} {1}: {2}' -f @($names.Keys | Where-Object { $names[$_] -eq $w.Name })[0], $g.Name, $g.Value.name } })
  $state = @{ '색' = $room.c; '치운 것' = @(Props $room.hide | ForEach-Object { $_.Name }); '옮긴 것' = $room.move; '물건' = $items; '걸친 것' = $gear; '무늬 있는 곳' = @(Props $room.pat | ForEach-Object { $_.Name }); '창밖을 새로 그렸나' = [bool]$room.view; '액자를 새로 그렸나' = [bool]$room.picture; '티비' = $room.tv; '불' = $room.light; '날씨' = $room.weather; '사람' = @($names.Keys) } | ConvertTo-Json -Depth 5 -Compress
  $new = @($job.asks | ForEach-Object { '{0}: {1}' -f $_.name, $_.text })
  $msg = '지금 방: ' + $state + "`n`n지금까지 나눈 말(오래된 것부터, '방'은 너의 대답): " + (ConvertTo-Json -InputObject $talk -Compress)
  if ($others.Count) { $msg += "`n`n다른 담당이 지금 하고 있는 부탁(건드리지 않는다): " + (ConvertTo-Json -InputObject $others -Compress) }
  @{ names = $names; msg = $msg + "`n`n새로 들어온 말(이것만 처리한다): " + (ConvertTo-Json -InputObject $new -Compress) }
}

$beat = [long]0; $polled = [long]0; $stop = Join-Path $root 'ai.stop'; $recent = New-Object Collections.Generic.Queue[long]
$wait = New-Object Collections.ArrayList; $seen = @{}; $did = 0
while (-not (Test-Path -LiteralPath $stop)) {
  try {
    # 파일이 새로 바뀌면 스스로 새 버전으로 다시 켜진다
    if (-not $Once -and (Now) - $polled -gt 1000 -and (Get-Item -LiteralPath $me).LastWriteTimeUtc -ne $born -and -not @($team | Where-Object { $_.job }).Count) {
      foreach ($g in $team) { Stop-Tool $g.run }; $lock.ReleaseMutex()
      Start-Process -FilePath 'powershell.exe' -WindowStyle Hidden -ArgumentList ('-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "{0}"' -f $me); exit 0
    }
    foreach ($g in $team) {
      if (-not $g.job) { continue }
      $r = Look $g; $job = $g.job; $why = ''
      if ($null -eq $r) { if ((Now) - $g.since -lt 60000) { continue }; $why = $g.label + ' 60초 넘음' } elseif (-not $r.ok) { $why = $r.text }
      $s = Get-Session
      if (-not $why) {
        try {
          $ans = Read-Answer $r.text; $up = To-Patch $ans.ops $job.names; $n = $up.Count; $say = ([string]$ans.say).Trim()
          if (-not $say -and @($up.Keys | Where-Object { $_ -notlike 'room/do/*' -and $_ -notlike 'room/gear/*' }).Count) { $say = '바꿔봤어요!' }
          $up['me/aiLast'] = @{ by = $g.label; sec = [Math]::Round(((Now) - $job.at) / 1000, 1); think = [Math]::Round(((Now) - $g.since) / 1000, 1); ops = $n }
          Finish $s $job $say $up; foreach ($k in $job.keys) { $seen[$k] = 2 }; $g.bad = 0
        } catch { $why = $_.Exception.Message }
      }
      $g.job = $null; $did++
      if ($g.kind -eq 'codex') { Stop-Tool $g.run }
      if ($why) {
        Note ($g.label + ': ' + $why); Stop-Tool $g.run; $g.run = $null; $g.bad++
        if ($g.kind -eq 'codex' -and $g.level -eq 0) { $g.level = 1; $g.bad = 0 }
        if ($g.bad -ge 3) { $g.off = (Now) + 600000; $g.bad = 0; if ($g.kind -eq 'codex') { $g.level = 0 } }
        $job.tries++; $job.avoid = $g.label
        try { Patch $s @{ 'me/aiErr' = ($g.label + ': ' + $why).Substring(0, [Math]::Min(200, ($g.label + ': ' + $why).Length)) } } catch { }
        if ($job.asks.Count -gt 1) { for ($i = $job.asks.Count - 1; $i -ge 0; $i--) { $wait.Insert(0, @{ keys = @($job.keys[$i]); asks = @($job.asks[$i]); at = [long]$job.asks[$i].at; tries = 1; avoid = $g.label }) } } # 묶음은 풀어서 하나 때문에 다 실패하지 않게
        elseif ($job.tries -ge 3) { Finish $s $job '이번 부탁은 실패했어요. 다시 한 번 말해주세요.' @{}; foreach ($k in $job.keys) { $seen[$k] = 2 } } else { $wait.Insert(0, $job) }
      }
      if ($g.kind -eq 'claude' -and -not $g.run) { try { Open-Claude $g } catch { Note $_.Exception.Message } }
    }
    if ((Now) - $polled -gt 1000) {
      $polled = Now; $s = Get-Session
      if ((Now) - $beat -gt 60000) { Patch $s @{ 'me/ai' = (Now); 'me/aiV' = $ver; 'me/aiInfo' = $info }; $beat = Now }
      $here = @{}
      foreach ($e in @(Props (Invoke-Json 'GET' "$($cfg.db)/asks.json?auth=$($s.token)" $null) | Sort-Object { [long]$_.Value.at })) {
        $here[$e.Name] = 1; if ($seen[$e.Name]) { continue }; $seen[$e.Name] = 1
        while ($recent.Count -and (Now) - $recent.Peek() -gt 3600000) { [void]$recent.Dequeue() }
        $job = @{ keys = @($e.Name); asks = @($e.Value); at = [long]$e.Value.at; tries = 0; avoid = '' }
        if ((Now) - $job.at -gt 86400000) { Finish $s $job '' @{} }
        elseif ($recent.Count -ge 200) { Finish $s $job '한 시간에 200번까지만 들을 수 있어요. 조금 이따 다시 말해주세요.' @{} }
        else { $recent.Enqueue((Now)); [void]$wait.Add($job) }
      }
      foreach ($k in @($seen.Keys)) { if ($seen[$k] -eq 2 -and -not $here[$k]) { $seen.Remove($k) } }
    }
    foreach ($g in $team) {
      if (-not $wait.Count) { break }
      if ($g.job -or $g.off -gt (Now)) { continue }
      $live = @($team | Where-Object { $_.off -le (Now) })
      $pick = @($wait | Where-Object { $live.Count -lt 2 -or $_.avoid -ne $g.label }); if (-not $pick.Count) { continue }
      $job = $pick[0]; $wait.Remove($job)
      # 일꾼이 모자라 밀렸으면 처음 온 부탁들은 묶어서 한 번에 맡긴다
      while ($wait.Count -gt 1 -and $job.asks.Count -lt 4 -and $job.tries -eq 0 -and $wait[0].tries -eq 0) { $x = $wait[0]; $wait.RemoveAt(0); $job.keys += $x.keys; $job.asks += $x.asks }
      try {
        $s = Get-Session; $others = @($team | Where-Object { $_.job } | ForEach-Object { foreach ($e in $_.job.asks) { '{0}: {1}' -f $e.name, $e.text } })
        $b = Brief $s $job $others; $job.names = $b.names; Give $g $job $b.msg
      } catch { $g.job = $null; $g.run = $null; $job.tries++; if ($job.tries -lt 3) { $wait.Insert(0, $job) } else { foreach ($k in $job.keys) { $seen[$k] = 0 } }; throw }
    }
  } catch {
    Note $_.Exception.Message
    if ($_.Exception.Response -and [int]$_.Exception.Response.StatusCode -eq 401) { Remove-Item -LiteralPath $sess -Force -ErrorAction SilentlyContinue }
    if (-not $Once) { Start-Sleep -Seconds 3 }
  }
  if ($Once -and ($did -ge [int]$env:NOWROOM_TURNS)) { break }
  Start-Sleep -Milliseconds 150
}
foreach ($g in $team) { Stop-Tool $g.run }
