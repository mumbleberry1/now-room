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
function Now { [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() }
function Note($m) { try { Add-Content -LiteralPath (Join-Path $root 'error.log') -Value ('{0} room-ai {1}' -f (Get-Date -Format s), ($m -replace '(auth|key)=[^&\s]+', '$1=...')) -Encoding UTF8 } catch { } }
function Props($o) { if ($null -eq $o) { @() } else { @($o.PSObject.Properties | Where-Object { $_.MemberType -eq 'NoteProperty' }) } }

function Ask-Ai([string]$prompt) {
  $exe = $env:NOWROOM_AI; $pre = ''
  if (-not $exe) {
    $c = @(Get-Command claude -CommandType Application -ErrorAction SilentlyContinue | Sort-Object { if ($_.Name -like '*.exe') { 0 } else { 1 } })
    $p = $(if ($c.Count) { $c[0].Path } else { Join-Path $env:USERPROFILE '.local\bin\claude.exe' })
    if (-not (Test-Path -LiteralPath $p)) { throw '클로드 코드를 찾지 못했습니다' }
    if ($p -like '*.exe') { $exe = $p } else { $exe = $env:ComSpec; $pre = '/d /c call "' + $p + '" ' }
  }
  $i = New-Object Diagnostics.ProcessStartInfo
  $i.FileName = $exe; $i.WorkingDirectory = $work; $i.UseShellExecute = $false; $i.CreateNoWindow = $true
  $i.Arguments = $pre + '-p --tools "" --strict-mcp-config --disallowedTools "mcp__*" --disable-slash-commands --setting-sources project --no-session-persistence --model sonnet --output-format text'
  $i.RedirectStandardInput = $true; $i.RedirectStandardOutput = $true; $i.RedirectStandardError = $true
  $i.StandardOutputEncoding = $u8; $i.StandardErrorEncoding = $u8
  $i.EnvironmentVariables['NOWROOM_SKIP'] = '1'
  $q = [Diagnostics.Process]::Start($i)
  $out = $q.StandardOutput.ReadToEndAsync(); $err = $q.StandardError.ReadToEndAsync()
  $b = $u8.GetBytes($prompt); $q.StandardInput.BaseStream.Write($b, 0, $b.Length); $q.StandardInput.BaseStream.Flush(); $q.StandardInput.Close()
  if (-not $q.WaitForExit(180000)) { try { if ($env:ComSpec) { & taskkill.exe /T /F /PID $q.Id 2>&1 | Out-Null } else { $q.Kill() } } catch { }; throw 'AI가 3분 안에 답하지 않았습니다' }
  $q.WaitForExit(); $t = $out.Result
  $a = $t.IndexOf('{'); $z = $t.LastIndexOf('}')
  if ($a -lt 0 -or $z -le $a) { throw ('AI 답을 읽지 못했습니다: ' + ($t + ' ' + $err.Result).Trim().Substring(0, [Math]::Min(200, ($t + ' ' + $err.Result).Trim().Length))) }
  $t.Substring($a, $z - $a + 1) | ConvertFrom-Json
}

$things = 'sofa wall floor rug bed desk table mat door frame curtain plant shelf monitor bedframe'.Split(' ')
$acts = 'dance jump stretch putt sweep water look read tv eat sit wave work sleep hug high talk pillow stand stop'.Split(' ')
function Num($v, $lo, $hi, $def) { $n = 0.0; if ([double]::TryParse([string]$v, [Globalization.NumberStyles]::Float, [Globalization.CultureInfo]::InvariantCulture, [ref]$n)) { [int][Math]::Max($lo, [Math]::Min($hi, $n)) } else { $def } }
function Art($o, $w, $h) {
  $rows = @($o.rows | Where-Object { $null -ne $_ } | ForEach-Object { ([string]$_) -creplace '[^a-zA-Z0-9.]', '.' } | Select-Object -First $h | ForEach-Object { $_.Substring(0, [Math]::Min($w, $_.Length)) })
  $pal = @(Props $o.pal | Where-Object { $_.Name -cmatch '^[a-zA-Z0-9]$' -and [string]$_.Value -match '^#[0-9a-fA-F]{6}$' } | Select-Object -First 40 | ForEach-Object { $_.Name + ([string]$_.Value).ToLower() })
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
      'gear' { $w = $names[[string]$o.who]; $slot = [string]$o.slot; if ($w -and $slot -cin 'head', 'body', 'hand') { $z = $(if ($slot -eq 'head') { Art $o 22 18 } elseif ($slot -eq 'body') { Art $o 18 17 } else { Art $o 12 16 }); if ($z) { $gn = ([string]$o.name).Trim(); if (-not $gn) { $gn = '옷' }; $z.name = $gn.Substring(0, [Math]::Min(20, $gn.Length)) }; $p["room/gear/$w/$slot"] = $z } }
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

$lock = New-Object Threading.Mutex($false, 'NowRoomAi'); try { if (-not $lock.WaitOne(0)) { exit 0 } } catch [Threading.AbandonedMutexException] { }
$beat = [long]0; $stop = Join-Path $root 'ai.stop'; $recent = New-Object Collections.Generic.Queue[long]
while (-not (Test-Path -LiteralPath $stop)) {
  try {
    $s = Get-Session
    if ((Now) - $beat -gt 60000) { Patch $s @{ 'me/ai' = (Now); 'me/aiV' = 2 }; $beat = Now }
    $asks = @(Props (Invoke-Json 'GET' "$($cfg.db)/asks.json?auth=$($s.token)" $null) | Sort-Object { [long]$_.Value.at })
    if ($asks.Count) {
      # 밀린 말은 한꺼번에 읽힌다. 앞뒤가 이어지는 부탁이 많고, 그래야 빨리 따라잡는다.
      $asks = @($asks | Select-Object -First 12); $up = @{}; foreach ($e in $asks) { $up["asks/$($e.Name)"] = $null }
      $fresh = @($asks | Where-Object { (Now) - [long]$_.Value.at -lt 86400000 }); $say = ''
      while ($recent.Count -and (Now) - $recent.Peek() -gt 3600000) { [void]$recent.Dequeue() }
      if ($fresh.Count -and $recent.Count -ge 200) { $say = '한 시간에 200번까지만 들을 수 있어요. 조금 이따 다시 말해주세요.' }
      elseif ($fresh.Count) {
        $recent.Enqueue((Now)); $why = ''
        $room = Invoke-Json 'GET' "$($cfg.db)/room.json?auth=$($s.token)" $null; $names = @{ '상현' = 'me' }
        foreach ($u in (Props (Invoke-Json 'GET' "$($cfg.db)/presence.json?auth=$($s.token)" $null))) { foreach ($tab in (Props $u.Value)) { if (-not $tab.Value.me) { $names[[string]$tab.Value.name] = $u.Name } } }
        foreach ($e in $fresh) { $n = [string]$e.Value.name; if ($n -and -not $names.ContainsKey($n)) { $names[$n] = [string]$e.Value.uid } }
        $today = [DateTimeOffset]::UtcNow.ToOffset([TimeSpan]::FromHours(9)).ToString('yyyy-MM-dd')
        $talk = @(Props (Invoke-Json 'GET' "$($cfg.db)/log/$today.json?orderBy=%22%24key%22&limitToLast=40&auth=$($s.token)" $null) | Where-Object { $_.Value.src -eq 'say' } | Sort-Object { [long]$_.Value.at } | Select-Object -Last 16 | ForEach-Object { '{0}: {1}' -f $_.Value.name, $_.Value.text })
        $items = @(Props $room.items | ForEach-Object { '{0} ({1}) x{2} y{3}' -f $_.Name, $_.Value.name, $_.Value.x, $_.Value.y })
        $gear = @(foreach ($w in (Props $room.gear)) { foreach ($g in (Props $w.Value)) { '{0} {1}: {2}' -f @($names.Keys | Where-Object { $names[$_] -eq $w.Name })[0], $g.Name, $g.Value.name } })
        $state = @{ '색' = $room.c; '치운 것' = @(Props $room.hide | ForEach-Object { $_.Name }); '옮긴 것' = $room.move; '물건' = $items; '걸친 것' = $gear; '무늬 있는 곳' = @(Props $room.pat | ForEach-Object { $_.Name }); '창밖을 새로 그렸나' = [bool]$room.view; '액자를 새로 그렸나' = [bool]$room.picture; '티비' = $room.tv; '불' = $room.light; '날씨' = $room.weather; '사람' = @($names.Keys) } | ConvertTo-Json -Depth 5 -Compress
        $new = @($fresh | ForEach-Object { '{0}: {1}' -f $_.Value.name, $_.Value.text })
        $msg = $guide + "`n`n지금 방: " + $state + "`n`n지금까지 나눈 말(오래된 것부터, '방'은 너의 대답): " + (ConvertTo-Json -InputObject $talk -Compress) + "`n`n새로 들어온 말(이것만 처리한다): " + (ConvertTo-Json -InputObject $new -Compress)
        for ($try = 1; $try -le 2; $try++) {
          try {
            $ans = Ask-Ai $msg; $more = To-Patch $ans.ops $names; foreach ($k in $more.Keys) { $up[$k] = $more[$k] }
            $say = ([string]$ans.say).Trim(); if (-not $say -and @($more.Keys | Where-Object { $_ -notlike 'room/do/*' -and $_ -notlike 'room/gear/*' }).Count) { $say = '바꿔봤어요!' }
            $why = ''; break
          } catch { $why = $_.Exception.Message; Note $why }
        }
        if ($why) { $say = '이번 부탁은 실패했어요. 다시 한 번 말해주세요.'; $up['me/aiErr'] = $why.Substring(0, [Math]::Min(200, $why.Length)) }
      }
      $s = Get-Session; $t = Now; $up['me/ai'] = $t; $beat = $t
      if ($say) {
        $day = [DateTimeOffset]::FromUnixTimeMilliseconds($t).ToOffset([TimeSpan]::FromHours(9)).ToString('yyyy-MM-dd')
        $up["log/$day/$t-room"] = @{ uid = $s.uid; name = '방'; src = 'say'; text = $say.Substring(0, [Math]::Min(200, $say.Length)); at = $t }; $up["days/$day"] = $true
      }
      try { Patch $s $up } catch {
        # 그림 하나가 규칙에 걸려 통째로 거절되면, 말은 지우고 알려서 같은 말을 끝없이 되풀이하지 않는다
        Note $_.Exception.Message; $few = @{ 'me/ai' = (Now) }; foreach ($e in $asks) { $few["asks/$($e.Name)"] = $null }
        $few["log/$today/$t-room"] = @{ uid = $s.uid; name = '방'; src = 'say'; text = '그림이 방에 안 들어가요. 조금 다르게 말해주세요.'; at = $t }; Patch $s $few
      }
    }
  } catch {
    Note $_.Exception.Message
    if ($_.Exception.Response -and [int]$_.Exception.Response.StatusCode -eq 401) { Remove-Item -LiteralPath $sess -Force -ErrorAction SilentlyContinue }
    if (-not $Once) { Start-Sleep -Seconds 20 }
  }
  if ($Once) { break }
  Start-Sleep -Seconds 2
}
