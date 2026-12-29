#!/usr/bin/env python3
"""install/*.ps1 을 더블클릭용 파일 하나(setup.cmd.txt)로 묶는다."""
import base64, pathlib
d = pathlib.Path(__file__).parent
VER = (d / 'VERSION').read_text().strip()
b = lambda n: base64.b64encode(b'\xef\xbb\xbf' + (d / n).read_text('utf-8').replace('\n', '\r\n').encode()).decode()
# cmd가 읽는 줄은 모두 영문이어야 한다. 아래쪽 본문은 PowerShell이 UTF-8로 읽는다.
head = '''@echo off
chcp 65001 >nul
title now-room
set "NOWROOM_SELF=%~f0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$t=[IO.File]::ReadAllText($env:NOWROOM_SELF,[Text.Encoding]::UTF8); $i=$t.LastIndexOf('#=PS=#'); & ([ScriptBlock]::Create($t.Substring($i)))"
pause
exit /b
#=PS=#
'''
body = r'''
$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch { }
$cfg = '__CONFIG__' | ConvertFrom-Json
$root = Join-Path $env:LOCALAPPDATA 'NowRoom'
$files = @{ 'hook.ps1' = '%HOOK%'; 'send.ps1' = '%SEND%'; 'install.ps1' = '%INST%'; 'common.ps1' = '%COMM%'; 'room-ai.ps1' = '%AI%'; 'room-ai.txt' = '%GUIDE%'; 'VERSION' = '%VERF%' }
$runKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
function Stop-RoomAi {
  Remove-ItemProperty -Path $runKey -Name 'NowRoomAi' -ErrorAction SilentlyContinue
  if (Test-Path -LiteralPath $root) { [IO.File]::WriteAllText((Join-Path $root 'ai.stop'), '') }
  Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -like '*NowRoom*room-ai.ps1*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
}
try {
  Write-Host ''; Write-Host '  지금 뭐 해 - PC 연결  버전 %VER%' -ForegroundColor Cyan; Write-Host ''
  $has = Test-Path -LiteralPath (Join-Path $root 'config.json')
  if ($has) {
    $a = Read-Host '  이미 연결된 PC입니다. 다시 연결하려면 Enter, 연결을 끊으려면 0'
    if ($a.Trim() -eq '0') {
      Stop-RoomAi
      & (Join-Path $root 'install.ps1') -Root $root -Remove
      Remove-Item -LiteralPath $root -Recurse -Force
      Write-Host ''; Write-Host '  연결을 끊었습니다. 이 PC의 프롬프트는 더 이상 올라가지 않습니다.' -ForegroundColor Cyan; return
    }
  }
  if ([string]$cfg.key -notmatch '^[0-9a-f]{48}$' -and $has) { try { $cfg.key = [string]([IO.File]::ReadAllText((Join-Path $root 'config.json')) | ConvertFrom-Json).key } catch { } }
  while ([string]$cfg.key -notmatch '^[0-9a-f]{48}$') {
    Write-Host '  사이트의 설정 > "내 다른 기기용 링크 복사"를 누른 뒤, 여기에 붙여넣고 Enter를 누르세요.'
    Write-Host '  (붙여넣기: 마우스 오른쪽 버튼)'
    $l = Read-Host '  링크'
    if ($l -match '[#&]k=([0-9a-f]{48})(?![0-9a-f])') { $cfg.key = $Matches[1] } else { Write-Host '  주인 링크가 아닙니다. 초대 링크가 아니라 "내 다른 기기용 링크"인지 확인해 주세요.' -ForegroundColor Yellow }
    Write-Host ''
  }
  $old = $null; if ($has) { try { $old = ([IO.File]::ReadAllText((Join-Path $root 'config.json')) | ConvertFrom-Json).pc } catch { } }
  $guess = if ($old) { $old } else { switch -Regex ($env:COMPUTERNAME) { 'localmain' { '로컬메인' } 'localsub' { '로컬서브' } default { '랩톱' } } }
  $pc = (Read-Host "  이 PC의 이름 (그냥 Enter = $guess)").Trim(); if (-not $pc) { $pc = $guess }
  if ($pc.Length -gt 30) { $pc = $pc.Substring(0, 30) }
  $def = $(if ($pc -match '로컬메인|localmain') { 'Y' } else { 'N' })
  Write-Host ''; Write-Host '  방 꾸미기 AI: 방에서 한 부탁("에펠탑 그려줘")을 이 PC의 클로드가 그려 줍니다. 항상 켜진 PC 한 대에서만 켜세요.'
  $w = (Read-Host "  이 PC에서 켤까요? Y/N (그냥 Enter = $def)").Trim(); if (-not $w) { $w = $def }
  $ai = $w -match '^(y|ㅛ|예|네)'
  Stop-RoomAi
  [void](New-Item -ItemType Directory -Path (Join-Path $root 'queue') -Force)
  foreach ($n in $files.Keys) { [IO.File]::WriteAllBytes((Join-Path $root $n), [Convert]::FromBase64String($files[$n])) }
  $o = @{ key = $cfg.key; api = $cfg.api; db = $cfg.db.TrimEnd('/'); pc = $pc }
  [IO.File]::WriteAllText((Join-Path $root 'config.json'), ($o | ConvertTo-Json -Compress), (New-Object Text.UTF8Encoding $false))
  Remove-Item -LiteralPath (Join-Path $root 'session.json') -Force -ErrorAction SilentlyContinue
  Write-Host ''
  powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'install.ps1') -Root $root
  # 시험 전송: '작업 끝' 신호 하나를 실제로 보내 본다. 로그에는 남지 않는다.
  $t = @{ src = 'claude'; ev = 'stop'; run = 'installtest'; auto = $false; at = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds(); text = '' } | ConvertTo-Json -Compress
  [IO.File]::WriteAllText((Join-Path $root ('queue\' + [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() + '-test.json')), $t)
  powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'send.ps1')
  $sent = $LASTEXITCODE
  Remove-Item -LiteralPath (Join-Path $root 'ai.stop') -Force -ErrorAction SilentlyContinue
  if ($ai) {
    $arg = '-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + (Join-Path $root 'room-ai.ps1') + '"'
    if (-not (Test-Path $runKey)) { [void](New-Item -Path $runKey -Force) }
    Set-ItemProperty -Path $runKey -Name 'NowRoomAi' -Value ('powershell.exe ' + $arg)
    Start-Process -FilePath 'powershell.exe' -WindowStyle Hidden -ArgumentList $arg
    $cx = (Get-Command codex -CommandType Application -ErrorAction SilentlyContinue) -or (Test-Path -LiteralPath (Join-Path $env:APPDATA 'npm\codex.cmd'))
    $cl = (Get-Command claude -CommandType Application -ErrorAction SilentlyContinue) -or (Test-Path -LiteralPath (Join-Path $env:USERPROFILE '.local\bin\claude.exe'))
    if ($cl) { Write-Host '  방 꾸미기 AI: 켜짐, 버전 %VER% (윈도우에 로그인하면 자동으로 켜집니다)' -ForegroundColor Green; Write-Host ('  일꾼: 클로드 + ' + $(if ($cx) { '코덱스' } else { '클로드 하나 더 (코덱스를 찾지 못했습니다)' })) -ForegroundColor Green } else { Write-Host '  방 꾸미기 AI: 켰지만 이 PC에서 클로드 코드를 찾지 못했습니다. 설치하고 로그인해야 작동합니다.' -ForegroundColor Yellow }
  }
  Write-Host ''
  if ($sent -eq 0) {
    Write-Host "  끝났습니다. '$pc'에서 넣는 프롬프트가 사이트에 올라갑니다." -ForegroundColor Cyan
    Write-Host '  이미 켜져 있는 AI 창은 껐다 켜야 적용됩니다.'
    Write-Host '  코덱스는 처음 한 번 /hooks 를 입력해 now-room 훅을 승인해야 합니다.'
  } else { Write-Host '  설정은 했지만 사이트에 연결하지 못했습니다. 인터넷을 확인하고 다시 실행해 주세요.' -ForegroundColor Yellow }
} catch { Write-Host ''; Write-Host ('  설치하지 못했습니다: ' + $_.Exception.Message) -ForegroundColor Red }
'''
out = head.replace('title now-room', 'title now-room v' + VER) + body.replace('%VER%', VER).replace('%VERF%', base64.b64encode(VER.encode()).decode()).replace('%HOOK%', b('hook.ps1')).replace('%SEND%', b('send.ps1')).replace('%INST%', b('install.ps1')).replace('%COMM%', b('common.ps1')).replace('%AI%', b('room-ai.ps1')).replace('%GUIDE%', b('room-ai.txt'))
(d / 'setup.cmd.txt').write_text(out, 'utf-8', newline='\n')
