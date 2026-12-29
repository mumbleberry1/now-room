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

$things = 'sofa wall floor rug bed desk table mat door frame curtain plant shelf monitor'.Split(' ')
$acts = 'dance jump stretch putt sweep water look read tv eat sit wave work sleep hug high talk'.Split(' ')
function Num($v, $lo, $hi, $def) { $n = 0.0; if ([double]::TryParse([string]$v, [Globalization.NumberStyles]::Float, [Globalization.CultureInfo]::InvariantCulture, [ref]$n)) { [int][Math]::Max($lo, [Math]::Min($hi, $n)) } else { $def } }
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
      'do' { $w = $names[[string]$o.who]; if ($w -and $acts -ccontains $v) { $p["room/do/$w"] = @{ act = $v; at = (Now) } } }
      'remove' { if ([string]$o.id -cmatch '^[a-z0-9_-]{1,40}$') { $p["room/items/$($o.id)"] = $null } }
      'item' {
        $rows = @($o.rows | ForEach-Object { ([string]$_) -creplace '[^a-zA-Z0-9.]', '.' } | Select-Object -First 48 | ForEach-Object { $_.Substring(0, [Math]::Min(64, $_.Length)) })
        $pal = @(Props $o.pal | Where-Object { $_.Name -cmatch '^[a-zA-Z0-9]$' -and [string]$_.Value -match '^#[0-9a-fA-F]{6}$' } | Select-Object -First 30 | ForEach-Object { $_.Name + ([string]$_.Value).ToLower() })
        $px = $rows -join '/'
        if ([string]$o.id -cmatch '^[a-z0-9_-]{1,40}$' -and $rows.Count -and $pal.Count -and $px.Length -le 3200) {
          $nm = ([string]$o.name).Trim(); if (-not $nm) { $nm = '물건' }
          $p["room/items/$($o.id)"] = @{ name = $nm.Substring(0, [Math]::Min(20, $nm.Length)); px = $px; pal = ($pal -join ','); x = (Num $o.x 0 320 160); y = (Num $o.y 10 200 170); s = (Num $o.s 1 3 1); act = $(if ([string]$o.act -in 'still', 'bob', 'sway', 'wander') { [string]$o.act } else { 'still' }); at = (Now) }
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
    if ((Now) - $beat -gt 60000) { Patch $s @{ 'me/ai' = (Now) }; $beat = Now }
    $list = @(Props (Invoke-Json 'GET' "$($cfg.db)/asks.json?auth=$($s.token)" $null) | Sort-Object { [long]$_.Value.at })
    foreach ($e in $list) {
      $q = $e.Value; $up = @{ "asks/$($e.Name)" = $null }; $say = ''
      while ($recent.Count -and (Now) - $recent.Peek() -gt 3600000) { [void]$recent.Dequeue() }
      if ((Now) - [long]$q.at -gt 86400000) { Patch $s $up; continue }
      if ($recent.Count -ge 60) { $say = '한 시간에 60개까지만 들어줄 수 있어요. 조금 이따 다시 말해주세요.' }
      else {
        $recent.Enqueue((Now))
        try {
          $room = Invoke-Json 'GET' "$($cfg.db)/room.json?auth=$($s.token)" $null; $names = @{ '상현' = 'me' }
          foreach ($u in (Props (Invoke-Json 'GET' "$($cfg.db)/presence.json?auth=$($s.token)" $null))) { foreach ($tab in (Props $u.Value)) { if (-not $tab.Value.me) { $names[[string]$tab.Value.name] = $u.Name } } }
          $items = @(Props $room.items | ForEach-Object { '{0} ({1}) x{2} y{3}' -f $_.Name, $_.Value.name, $_.Value.x, $_.Value.y })
          $state = @{ '색' = $room.c; '치운 것' = @(Props $room.hide | ForEach-Object { $_.Name }); '옮긴 것' = $room.move; '물건' = $items; '티비' = $room.tv; '불' = $room.light; '날씨' = $room.weather; '지금 있는 사람' = @($names.Keys) } | ConvertTo-Json -Depth 5 -Compress
          $ans = Ask-Ai ($guide + "`n`n지금 방: " + $state + "`n말한 사람: " + (ConvertTo-Json -InputObject ([string]$q.name)) + "`n한 말: " + (ConvertTo-Json -InputObject ([string]$q.text)))
          $more = To-Patch $ans.ops $names; foreach ($k in $more.Keys) { $up[$k] = $more[$k] }
          $say = ([string]$ans.say).Trim()
          if (-not $say) { $say = $(if ($more.Count) { '바꿔봤어요!' } else { '이건 방에서 할 수 없는 일이에요.' }) }
        } catch { Note $_.Exception.Message; $say = '이번 부탁은 실패했어요. 다시 한 번 말해주세요.' }
      }
      $s = Get-Session; $t = Now; $day = [DateTimeOffset]::FromUnixTimeMilliseconds($t).ToOffset([TimeSpan]::FromHours(9)).ToString('yyyy-MM-dd')
      $up["log/$day/$t-room"] = @{ uid = $s.uid; name = '방'; src = 'say'; text = $say.Substring(0, [Math]::Min(200, $say.Length)); at = $t }; $up["days/$day"] = $true; $up['me/ai'] = $t
      Patch $s $up
    }
  } catch {
    Note $_.Exception.Message
    if ($_.Exception.Response -and [int]$_.Exception.Response.StatusCode -eq 401) { Remove-Item -LiteralPath $sess -Force -ErrorAction SilentlyContinue }
    if (-not $Once) { Start-Sleep -Seconds 20 }
  }
  if ($Once) { break }
  Start-Sleep -Seconds 4
}
