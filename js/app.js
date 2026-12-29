import { createRoom, poseOf } from './room.js?v=f9c6f642';
import { command, isRequest, aboutRoom } from './command.js?v=f9c6f642';
import { OWNER_NAME, firebaseConfig } from './config.js?v=f9c6f642';
import { connect as fire, dayKey } from './backend.js?v=f9c6f642';

const $ = s => document.querySelector(s);
const store = { get(k) { try { return localStorage.getItem('nowroom.' + k); } catch { return null; } }, set(k, v) { try { localStorage.setItem('nowroom.' + k, v); } catch { /* 저장 불가 브라우저 */ } } };
const SRC = { claude: '클로드', codex: '코덱스', gemini: '제미나이', antigravity: '안티그래비티' };
const MIN = 60e3;
const link = new URLSearchParams(location.hash.slice(1));
if (location.hash) history.replaceState(null, '', location.pathname + location.search);
let api, owner = false, name = '', toastT;

function toast(t) { const e = $('#toast'); e.textContent = t; e.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { e.hidden = true; }, 2600); }
const hhmm = t => new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false }).format(t);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

function gate(html, onSubmit) {
  const g = $('#gate'); g.innerHTML = `<form>${html}<p class="err" hidden></p></form>`; g.hidden = false;
  const f = g.querySelector('form'), b = f.querySelector('button'), err = f.querySelector('.err');
  (f.querySelector('input:not([value])') || f.querySelector('input'))?.focus();
  f.onsubmit = async e => {
    e.preventDefault(); if (b) b.disabled = true; err.hidden = true;
    try { await onSubmit(Object.fromEntries(new FormData(f))); } catch (x) { err.textContent = x.say || '연결이 안 됩니다. 인터넷을 확인하고 다시 눌러주세요.'; err.hidden = false; }
    if (b) b.disabled = false;
  };
}
const oops = say => Object.assign(new Error(say), { say });
const denied = x => /permission|denied/i.test((x.code || '') + x.message);

async function start() {
  if (!firebaseConfig && !window.NOWROOM_DEMO) return gate('<h1>아직 준비 중입니다</h1>', () => {});
  try { api = await (window.NOWROOM_DEMO || fire)(); } catch (x) { console.error(x); return gate('<h1>연결하지 못했습니다</h1><p>인터넷을 확인해 주세요.</p><button>다시 연결</button>', () => location.reload()); }
  if (!(await api.isSetUp())) return setUp();
  const code = link.get('c') || store.get('code'), key = link.get('k') || store.get('key'), nick = store.get('name');
  if (key) { try { await api.claim(key); store.set('key', key); if (code) store.set('code', code); owner = true; return enter(OWNER_NAME); } catch (x) { if (!denied(x)) throw x; } }
  if (code && nick) { try { await api.join(code); store.set('code', code); return enter(nick); } catch (x) { if (!denied(x)) throw x; } }
  gate(`<h1>지금 뭐 해</h1><label>닉네임<input name="nick" maxlength="12" required autocomplete="off"></label>${link.get('c') ? '' : '<label>초대 코드<input name="code" required autocomplete="off"></label>'}<button>들어가기</button>`, async v => {
    const n = v.nick.trim(), k = (v.code || link.get('c') || '').trim(); if (!n) throw oops('닉네임을 적어주세요.');
    try { await api.join(k); } catch (x) { if (denied(x)) { link.delete('c'); throw oops('초대 코드가 맞지 않습니다.'); } throw x; }
    store.set('code', k); store.set('name', n); enter(n);
  });
  const i = $('#gate input[name=nick]'); if (i && nick) i.value = nick;
}
function setUp() {
  gate('<h1>처음 설정</h1><p>이 화면은 한 번만 나옵니다. 지금 이 브라우저가 주인이 됩니다.</p><label>초대 코드 (8자 이상)<input name="code" minlength="8" maxlength="40" required autocomplete="off"></label><button>이 코드로 시작하기</button>', async v => {
    const code = v.code.trim(); if (code.length < 8) throw oops('8자 이상으로 정해주세요.');
    const key = [...crypto.getRandomValues(new Uint8Array(24))].map(b => b.toString(16).padStart(2, '0')).join('');
    store.set('key', key); store.set('code', code);
    try { await api.setUp(code, key); } catch (x) { if (denied(x)) throw oops('이미 설정이 끝난 방입니다. 새로고침해 주세요.'); throw x; }
    await api.claim(key); owner = true; enter(OWNER_NAME);
  });
}

function enter(n) {
  name = n; $('#gate').hidden = true; $('#app').hidden = false;
  const room = createRoom($('#room'), $('#bubbles'), () => api.now());
  let me = {}, crowd = {}, deco = {}, names = {}, lastSay = JSON.parse(store.get('say') || 'null');
  const setPresence = api.enter(name, owner, !owner && lastSay && api.now() - lastSay.at < 180 * MIN ? { say: lastSay.say, sayAt: lastSay.at } : {});

  function paint() {
    const t = api.now(), last = me.last, people = [];
    const age = last ? t - last.at : Infinity, busy = Object.values(me.run || {}).some(at => t - at < 30 * MIN);
    let pose = 'roam', text = '';
    if (last?.src === 'say' && age < 60 * MIN && !busy) { pose = poseOf(last.text); text = age < 12 * MIN ? last.text : ''; }
    else if (last && last.src !== 'say' && age < 45e3) { pose = 'mic'; text = last.text; }
    else if (busy) { pose = 'watch'; text = last && age < 30 * MIN ? last.text : ''; }
    else if (age < 60 * MIN) { text = age < 10 * MIN ? last.text : ''; }
    else if (age > 90 * MIN) { const h = +new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Seoul', hour: '2-digit' }).format(t); if (h >= 23 || h < 9) pose = 'sleep'; }
    people.push({ id: 'me', name: OWNER_NAME, me: true, pose, text });
    const here = []; names = { [OWNER_NAME]: 'me' };
    for (const [uid, tabs] of Object.entries(crowd)) {
      const p = Object.values(tabs).sort((a, b) => (b.sayAt || 0) - (a.sayAt || 0) || b.at - a.at)[0];
      if (!p) continue; here.push(p.me ? OWNER_NAME : p.name);
      if (!p.me) { names[p.name] = uid; const fresh = p.say && t - p.sayAt < 60 * MIN; people.push({ id: uid, name: p.name, pose: fresh ? poseOf(p.say) : 'roam', text: fresh && t - p.sayAt < 12 * MIN ? p.say : '' }); }
    }
    room.sync(people.slice(0, 12));
    $('#online').textContent = `접속 ${here.length}명`;
    $('#onlineList').replaceChildren(...here.map(x => el('li', '', x)));
  }
  api.watchMe(v => { me = v; paint(); });
  api.watchPresence(v => { crowd = v; paint(); });
  api.watchRoom(v => { deco = v; room.decorate(v); });
  api.watchAsks(list => { const a = list.filter(x => api.now() - x.at < 5 * MIN).sort((x, y) => x.at - y.at)[0]; $('#making').hidden = !a || !awake(); if (a) $('#making').textContent = `${a.name}의 말 듣는 중`; });
  const awake = () => api.now() - (me.ai || 0) < 3 * MIN;
  setInterval(paint, 15e3);

  $('#sayForm').onsubmit = async e => {
    e.preventDefault(); const i = $('#say'), text = i.value.trim(); if (!text) return;
    i.value = '';
    try {
      await api.say(name, text, owner);
      order(text);
      if (!owner) { lastSay = { say: text, at: api.now() }; store.set('say', JSON.stringify(lastSay)); setPresence({ say: text, sayAt: lastSay.at }); }
    } catch { i.value = text; toast('남기지 못했습니다. 다시 눌러주세요.'); }
  };
  // 뜻이 분명한 말은 바로 바꾸고, 나머지는 모두 AI가 앞뒤 대화까지 읽고 판단한다
  let asked = 0;
  async function order(text) {
    try {
      const patch = command(text, { who: owner ? 'me' : api.uid, names, room: deco });
      if (patch) return await api.decorate(patch);
      if (!(me.aiV >= 2) && !isRequest(text)) return; // 옛 일꾼은 부탁만 알아듣는다
      if (owner && !aboutRoom(text) && api.now() - asked > 3 * MIN) return; // 방금 한 부탁을 고쳐 말하는 동안은 짧은 말도 보낸다
      if (owner && aboutRoom(text)) asked = api.now();
      await api.ask(name, text);
      if (!awake() && isRequest(text)) toast('이 부탁은 방 꾸미기 AI가 켜지면 들어줍니다.');
    } catch (x) { console.error(x); toast('방을 바꾸지 못했습니다. 다시 말해주세요.'); }
  }
  logView(e => room.wow(e.me ? 'me' : e.uid)); menus(() => ({ on: awake(), info: me.aiInfo || `v${me.aiV || 1}` }));
}

// 앱이 프롬프트에 붙인 안내문과 하위 에이전트 보고는 보여주지 않는다
const INNER = /<system-reminder>[\s\S]*?<\/system-reminder>/g;
function clean(e) {
  if (/^\s*<(task-notification|agent-message|teammate-message|cross-session-message)/.test(e.text)) return null;
  const text = e.text.replace(INNER, '').trim(); if (!text) return null;
  return text === e.text.trim() ? e : { ...e, text, auto: /^\[인계\]/.test(text) || undefined };
}
function logView(onNew) {
  let day = dayKey(api.now()), today = day, days = [day], stop, first = true;
  const list = $('#list'), open = new Set();
  const label = d => { const n = Math.round((Date.parse(today) - Date.parse(d)) / 864e5), s = new Intl.DateTimeFormat('ko-KR', { timeZone: 'UTC', month: 'long', day: 'numeric', weekday: 'short' }).format(Date.parse(d)); return n === 0 ? '오늘' : n === 1 ? '어제' : s; };
  function head() { $('#day').textContent = label(day); const i = days.indexOf(day); $('#prevDay').disabled = i <= 0; $('#nextDay').disabled = i < 0 || i >= days.length - 1; }
  function go(d) { stop?.(); day = d; first = true; open.clear(); list.replaceChildren(); $('#toTop').hidden = true; head(); stop = api.watchDay(d, render); }
  function render(items) {
    const away = list.scrollTop > 60, before = list.scrollHeight, had = new Set([...list.children].map(x => x.dataset.id));
    const old = new Map([...list.children].map(x => [x.dataset.id, x]));
    items = items.map(clean).filter(Boolean).sort((a, b) => b.at - a.at);
    list.replaceChildren(...(items.length ? items.map(e => old.get(e.id) || row(e)) : [el('li', 'empty', day === today ? '오늘은 아직 기록이 없습니다.' : '남은 기록이 없습니다.')]));
    list.querySelectorAll('li[data-id]:not([data-ok])').forEach(li => { li.dataset.ok = 1; const p = li.querySelector('p'); if (p.scrollHeight > p.clientHeight + 2) { const b = el('button', 'more', '전체 보기'); b.type = 'button'; b.onclick = () => { b.textContent = p.classList.toggle('clip') ? '전체 보기' : '접기'; }; p.after(b); } });
    if (!first) { const n = items.find(e => !had.has(e.id) && !e.auto && api.now() - e.at < 20e3); if (n) onNew(n); }
    if (!first && away) { list.scrollTop += list.scrollHeight - before; if (items.some(e => !had.has(e.id))) $('#toTop').hidden = false; }
    first = false;
  }
  function row(e) {
    const mine = e.me === true, li = el('li', (mine ? 'mine' : e.name === '방' ? 'house' : '') + (e.auto ? ' auto' : '')); li.dataset.id = e.id;
    const box = el('div'), h = el('div', 'head');
    h.append(el('span', 'who', mine ? OWNER_NAME : e.name));
    if (SRC[e.src]) h.append(el('span', 'src', `${SRC[e.src]}${e.auto ? ', AI끼리' : ''}${e.pc ? ', ' + e.pc : ''}`));
    if (owner || e.uid === api.uid) { const b = el('button', 'del', '삭제'); b.type = 'button'; let armed; b.onclick = async () => { if (!armed) { armed = true; b.textContent = '정말 삭제'; b.style.opacity = 1; setTimeout(() => { armed = false; b.textContent = '삭제'; b.style.opacity = ''; }, 3000); return; } try { await api.remove(day, e.id); } catch { toast('삭제하지 못했습니다.'); } }; h.append(b); }
    const tm = el('time', '', hhmm(e.at)); tm.dateTime = new Date(e.at).toISOString();
    box.append(h, el('p', 'clip', e.text)); li.append(tm, box); return li;
  }
  api.watchDays(d => { days = [...new Set([...d, today])].sort(); head(); });
  $('#prevDay').onclick = () => go(days[days.indexOf(day) - 1]);
  $('#nextDay').onclick = () => go(days[days.indexOf(day) + 1]);
  $('#toTop').onclick = () => { list.scrollTop = 0; $('#toTop').hidden = true; };
  list.onscroll = () => { if (list.scrollTop < 20) $('#toTop').hidden = true; };
  setInterval(() => { const t = dayKey(api.now()); if (t !== today) { const follow = day === today; today = t; days = [...new Set([...days, t])].sort(); follow ? go(t) : head(); } }, 20e3);
  go(day);
}

function menus(status) {
  const pair = (b, p) => { b.onclick = e => { e.stopPropagation(); const o = p.hidden; document.querySelectorAll('.pop').forEach(x => { x.hidden = true; }); p.hidden = !o; b.setAttribute('aria-expanded', o); }; };
  pair($('#online'), $('#onlineList')); pair($('#menuBtn'), $('#menu'));
  document.addEventListener('click', () => document.querySelectorAll('.pop').forEach(x => { x.hidden = true; }));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') document.querySelectorAll('.pop').forEach(x => { x.hidden = true; }); });
  const item = (t, fn) => { const b = el('button', '', t); b.type = 'button'; b.onclick = fn; $('#menu').append(b); };
  const base = location.origin + location.pathname;
  const copy = async (t, ok) => { try { await navigator.clipboard.writeText(t); toast(ok); } catch { toast('복사하지 못했습니다. 브라우저의 복사 권한을 확인해 주세요.'); } };
  if (owner) { const v = el('p', 'ver'); $('#menu').append(v); $('#menuBtn').addEventListener('click', () => { const on = status().on; v.textContent = `방 AI: ${on ? status().info : '꺼짐'}`; }); }
  if (!owner) return item('닉네임 바꾸기', () => { store.set('name', ''); location.reload(); });
  item('초대 링크 복사', () => copy(`${base}#c=${encodeURIComponent(store.get('code') || '')}`, '초대 링크를 복사했습니다.'));
  item('내 다른 기기용 링크 복사', () => copy(`${base}#k=${store.get('key')}&c=${encodeURIComponent(store.get('code') || '')}`, '복사했습니다. 주인 권한이 들어 있으니 본인만 쓰세요.'));
  item('PC 설치 파일 받기', async () => {
    try {
      const t = await (await fetch('install/setup.cmd.txt', { cache: 'no-store' })).text();
      const cfg = { key: store.get('key'), api: firebaseConfig.apiKey, db: firebaseConfig.databaseURL };
      const s = t.replace('__CONFIG__', JSON.stringify(cfg)).replace(/\r?\n/g, '\r\n');
      const a = el('a'); a.href = URL.createObjectURL(new Blob([s], { type: 'application/octet-stream' })); a.download = `now-room-setup-v${(await (await fetch('install/VERSION', { cache: 'no-store' })).text()).trim()}.cmd`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5e3);
    } catch { toast('설치 파일을 받지 못했습니다. 다시 눌러주세요.'); }
  });
}
start().catch(x => { console.error(x); gate('<h1>연결하지 못했습니다</h1><button>다시 연결</button>', () => location.reload()); });
