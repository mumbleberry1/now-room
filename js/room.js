// 도트 방. 초당 8장만 그리고, 탭이 가려지면 멈춘다. 행동은 서버 시각으로 정해서 보는 사람마다 같은 장면이 나온다.
import { parse } from './sprites.js?v=f9c6f642';
const W = 320, H = 216, FLOOR = 92, SLOT = 14e3;
export const POSES = [
  ['sleep', /잠|자는|잘게|자러|취침|졸|낮잠|누워|누웠|쉬는|쉴|sleep/i],
  ['eat', /밥|먹|식사|점심|저녁|아침|커피|카페|간식|라면|치킨|술|맥주|요리|설거지/],
  ['work', /운동|헬스|러닝|달리기|요가|필라테스|산책|골프|연습장/],
  ['sweep', /청소|빨래|정리/],
  ['read', /공부|책|독서|시험|숙제|강의|수업/],
  ['tv', /넷플|유튜브|영화|드라마|티비|tv|게임|폰|통화|전화|수다/i],
  ['desk', /일하|업무|회사|근무|회의|작업|야근|컴퓨터|서류|출근/],
  ['out', /외출|나가|나왔|운전|이동|버스|지하철|택시|약속|퇴근|가는 중|쇼핑|병원|미용실/],
];
// 물음이나 부탁은 '지금 하는 일'이 아니다
export const poseOf = t => (/[?？]|(줘|해봐|주라|켜|꺼)[\s!~.ㅋㅎ]*$/.test(t || '') ? 'roam' : (POSES.find(p => p[1].test(t || '')) || ['roam'])[0]);
const DEF = { sofa: '#3a99a0', wall: '#8fa9c9', floor: '#b9794a', rug: '#c4d2e8', bed: '#e98aa4', bedframe: '#6f4630', desk: '#8a5636', table: '#8a5636', mat: '#8f72d2', door: '#8b5a3c', frame: '#6f4630', curtain: '#f3f0e6', plant: '#4fa06a', shelf: '#6f4630', monitor: '#1c2944' };
const FREE = ['water', 'look', 'tv', 'read', 'stretch', 'dance', 'eat', 'putt', 'sweep', 'sit', 'walk', 'walk', 'work', 'jump', 'wave'];
const PAIR = ['talk', 'talk', 'hug', 'dance', 'high'];
const SHIRTS = ['#2c9170', '#7b5cc4', '#d08a1c', '#2f7fb8', '#b8506e', '#5f7f2c'], HAIR = ['#4a2f22', '#2a2326', '#7a4a26', '#59333c'];
const ICON = { heart: ['#ff5f86', '.a.a./aaaaa/aaaaa/.aaa./..a..'], note: ['#fff', '..aaa/..a.a/..a.a/.aa.a/.aa..'], dots: ['#fff', '...../...../a.a.a'], bang: ['#ffd84a', '.a./.a./.a./.../.a.'], drop: ['#a9e6ff', '..a../.aaa./.aaa./..a..'], star: ['#ffd84a', '..a../.aaa./aaaaa/.a.a.'] };
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const memo = new Map();
const shade = (c, f) => { const k = c + f; if (!memo.has(k)) { if (memo.size > 600) memo.clear(); memo.set(k, '#' + hex(c).map(v => Math.max(0, Math.min(255, Math.round(f < 1 ? v * f : v + (255 - v) * (f - 1)))).toString(16).padStart(2, '0')).join('')); } return memo.get(k); };
const rnd = n => { let x = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967296; };
const hash = s => [...s].reduce((v, ch) => (v * 31 + ch.charCodeAt(0)) >>> 0, 7);

export function createRoom(canvas, layer, now = Date.now) {
  const c = canvas.getContext('2d'), actors = new Map(), sprites = new Map(), arts = new Map();
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  c.imageSmoothingEnabled = false;
  const bg = document.createElement('canvas'); bg.width = W; bg.height = H;
  let tick = 0, scale = 1, ox = 0, oy = 0, timer = 0, key = '', R = {};
  const r = (g, x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x | 0, y | 0, w, h); };
  const col = k => (/^#[0-9a-f]{6}$/.test(R.c?.[k] || '') ? R.c[k] : DEF[k]);
  const off = k => { const m = R.move?.[k]; return m ? [m.x | 0, m.y | 0] : [0, 0]; };
  const shown = k => !R.hide?.[k];
  const night = () => { if (R.sky) return R.sky === 'night'; const h = new Date().getHours(); return h < 6 || h >= 19; };

  // AI가 그린 그림 조각은 한 번만 만들어 두고 다시 쓴다
  const art = o => { if (!o?.px) return null; const k = o.px + o.pal; let v = arts.get(k); if (!v) { if (arts.size > 80) arts.clear(); v = parse(o); arts.set(k, v); } return v; };
  const tile = (g, k, x, y, w, h) => { const a = art(R.pat?.[k]); if (!a) return; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); for (let j = y; j < y + h; j += a.height) for (let i = x; i < x + w; i += a.width) g.drawImage(a, i, j); g.restore(); };

  const FURN = {
    window(g) {
      const h = new Date().getHours(), n = night(), dusk = !R.sky && (h === 18 || h === 6), k = col('curtain');
      r(g, 116, 14, 62, 46, k); r(g, 119, 17, 56, 40, n ? '#16224a' : dusk ? '#f0a077' : '#bfe3f5');
      if (n) { r(g, 158, 22, 8, 8, '#f7e9b0'); r(g, 156, 21, 6, 6, '#16224a'); [[126, 24], [136, 38], [150, 28], [168, 44], [130, 48]].forEach(p => r(g, p[0], p[1], 1, 1, '#fff')); }
      else { r(g, 126, 26, 16, 4, '#fff'); r(g, 130, 23, 8, 3, '#fff'); r(g, 154, 36, 14, 4, '#fff'); }
      const v = art(R.view); if (v) { g.imageSmoothingEnabled = false; g.drawImage(v, 119, 17, 56, 40); }
      if (R.c?.curtain) { r(g, 110, 10, 74, 4, shade(k, .75)); [[112, 0], [170, 0]].forEach(([x]) => { r(g, x, 14, 12, 50, k); for (let i = 2; i < 12; i += 4) r(g, x + i, 14, 1, 50, shade(k, .82)); }); }
    },
    shelf(g) { const k = col('shelf'); r(g, 14, 22, 34, 3, k); r(g, 14, 42, 34, 3, k); ['#c93562', '#f1c453', '#2c9170', '#f3f0e6', '#2f7fb8', '#7b5cc4'].forEach((b, i) => { r(g, 16 + i * 5, 12 + (i % 3), 4, 10 - (i % 3), b); r(g, 40 - i * 4, 33 + (i % 2), 3, 9 - (i % 2), b); }); },
    frame(g) { r(g, 226, 18, 26, 20, col('frame')); r(g, 228, 20, 22, 16, '#dff0e4'); r(g, 228, 30, 22, 6, '#5da271'); r(g, 241, 23, 1, 9, '#fff'); r(g, 242, 23, 5, 3, '#c93562'); const v = art(R.picture); if (v) { g.imageSmoothingEnabled = false; g.drawImage(v, 228, 20, 22, 16); } },
    door(g) { const k = col('door'); r(g, 286, 34, 28, FLOOR - 34, shade(k, .8)); r(g, 289, 37, 22, FLOOR - 37, k); r(g, 305, 64, 3, 3, '#f1c453'); },
    rug(g) { const k = col('rug'); r(g, 142, 146, 74, 34, shade(k, 1.5)); r(g, 145, 149, 68, 28, k); tile(g, 'rug', 145, 149, 68, 28); },
    mat(g) { const k = col('mat'); r(g, 88, 168, 44, 16, shade(k, .85)); r(g, 90, 170, 40, 12, k); },
    bed(g) { const k = col('bed'); r(g, 160, 78, 60, 30, col('bedframe')); r(g, 162, 80, 56, 22, '#fff'); r(g, 178, 80, 40, 24, k); tile(g, 'bed', 181, 80, 37, 24); r(g, 178, 80, 3, 24, shade(k, 1.5)); r(g, 164, 83, 11, 14, '#e6ecf6'); },
    sofa(g) { const k = col('sofa'), a = shade(k, .83), b = shade(k, .69); r(g, 236, 98, 54, 16, a); r(g, 236, 112, 54, 14, k); tile(g, 'sofa', 239, 98, 48, 28); r(g, 232, 104, 7, 24, b); r(g, 287, 104, 7, 24, b); r(g, 262, 112, 1, 12, a); },
    plant(g) { const k = col('plant'); r(g, 226, 88, 6, 7, '#c4603c'); r(g, 224, 78, 4, 9, shade(k, .85)); r(g, 229, 75, 4, 12, k); },
  };
  const at = (g, k, fn) => { if (!shown(k)) return; const [x, y] = off(k); g.save(); g.translate(x, y); fn(g); g.restore(); };
  function paintBg() {
    const k = new Date().getHours() + JSON.stringify([R.c, R.hide, R.move, R.sky, R.pat, R.view, R.picture]); if (k === key) return; key = k;
    const g = bg.getContext('2d'), n = night(), w = shade(col('wall'), n ? .65 : 1), f = shade(col('floor'), n ? .8 : 1);
    r(g, 0, 0, W, FLOOR, w); if (R.pat?.wall) tile(g, 'wall', 0, 0, W, FLOOR - 5); else for (let x = 0; x < W; x += 16) r(g, x, 0, 1, FLOOR, shade(w, .93)); r(g, 0, FLOOR - 5, W, 5, shade(w, .74));
    r(g, 0, FLOOR, W, H - FLOOR, f);
    for (let y = FLOOR, i = 0; y < H; y += 12, i++) { r(g, 0, y, W, 1, shade(f, .86)); for (let x = (i % 2) * 34; x < W; x += 68) r(g, x, y, 1, 12, shade(f, .86)); }
    tile(g, 'floor', 0, FLOOR, W, H - FLOOR);
    FURN.window(g); ['shelf', 'frame', 'door', 'rug', 'mat', 'bed', 'sofa', 'plant'].forEach(k => at(g, k, FURN[k]));
  }
  function desk(using) {
    const k = col('monitor'), on = using || R.tv === true;
    at(c, 'monitor', () => {
      const [dx, dy] = shown('monitor') && !R.move?.monitor ? off('desk') : [0, 0]; c.translate(dx, dy);
      r(c, 44, 78, 48, 22, k); r(c, 46, 80, 44, 17, on ? '#a9e6ff' : '#33456c');
      if (using) for (let i = 0; i < 4; i++) r(c, 49, 83 + i * 3, 10 + ((tick * 3 + i * 11) % 26), 1, '#1c5f80');
      else if (on) { const s = Math.floor(tick / 24) % 3; r(c, 46, 80, 44, 17, ['#6fc3e8', '#f3b36b', '#4d5aa8'][s]); if (s === 0) { r(c, 46, 91, 44, 6, '#4f9a57'); r(c, 52 + tick % 30, 86, 6, 5, '#fff'); } else if (s === 1) { r(c, 74, 83, 7, 7, '#fff2b0'); r(c, 46, 92, 44, 5, '#b8643a'); } else { r(c, 60, 84, 6, 7, '#f2c6a0'); r(c, 70, 84, 6, 7, '#f2c6a0'); r(c, 58, 91, 9, 6, '#d8344f'); r(c, 69, 91, 9, 6, '#5fc9b4'); } }
      r(c, 65, 100, 6, 4, k);
    });
    at(c, 'desk', () => { const d = col('desk'), e = shade(d, .8); r(c, 32, 103, 74, 6, d); r(c, 32, 109, 74, 3, e); r(c, 34, 112, 4, 18, e); r(c, 100, 112, 4, 18, e); r(c, 56, 102, 24, 2, '#f3f0e6'); r(c, 88, 97, 5, 6, '#c93562'); });
  }
  const table = () => at(c, 'table', () => { const d = col('table'), e = shade(d, .8); r(c, 158, 160, 42, 5, d); r(c, 158, 165, 42, 2, e); r(c, 161, 167, 3, 11, e); r(c, 194, 167, 3, 11, e); });

  function icon(name, x, y) { const [k, px] = ICON[name]; px.split('/').forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === 'a') { r(c, x + i, y + j, 1, 1, k); } }); }
  const EMO = { talk: ['dots', 'note', 'dots', 'heart', 'bang'], hug: ['heart'], dance: ['note'], work: ['drop'], sweep: ['drop', 'note'], look: ['dots'], putt: ['star', 'dots'], high: ['star'], pillow: ['star', 'heart'], water: ['note'], jump: ['star'], smile: ['note', 'star'], love: ['heart'], cry: ['drop'], angry: ['bang'] };

  function person(a) {
    const x = Math.round(a.x), y = Math.round(a.y), t = tick + a.seed, p = a.moving ? 'walk' : a.act, f = a.dir, m4 = t % 4, m8 = t % 8;
    const skin = '#f2c6a0', S = a.shirt, hr = a.hair, pants = '#2c3a5e';
    if (p === 'sleep') {
      const [bx0, by0] = off('bed'), bx = 164 + bx0, by = 81 + by0 + (a.lane % 2) * 11;
      r(c, bx, by, 11, 10, skin); r(c, bx - 1, by - 1, 6, 12, hr); r(c, bx + 7, by + 3, 1, 2, '#1c2944'); r(c, bx + 7, by + 6, 1, 2, '#1c2944');
      const z = Math.floor(t / 4) % 3;
      for (let i = 0; i <= z; i++) { const s = 3 + i, zx = 176 + bx0 + i * 6, zy = 74 + by0 - i * 7; r(c, zx, zy, s, 1, '#fff'); r(c, zx, zy + s - 1, s, 1, '#fff'); for (let k = 1; k < s - 1; k++) r(c, zx + s - 1 - k, zy + k, 1, 1, '#fff'); }
      return;
    }
    const chair = p === 'desk' || p === 'watch', sit = p === 'read' || p === 'tv' || chair, low = p === 'sit', back = chair || p === 'look';
    const step = p === 'walk' ? (m4 < 2 ? 1 : -1) : 0;
    const hop = p === 'jump' ? [0, -5, -9, -5][m4] : p === 'work' ? [0, -3, -5, -3][m4] : p === 'dance' ? [0, -2, 0, -2][m4] : p === 'high' ? (m8 < 2 ? -5 : 0) : a.wow > tick ? [0, -4, -4, 0][t % 4] : 0;
    const sway = p === 'dance' ? [-2, 0, 2, 0][Math.floor(t / 2) % 4] : p === 'stretch' ? [-2, -2, 0, 2, 2, 0][Math.floor(t / 4) % 6] : 0;
    const bob = hop || p === 'walk' ? 0 : (t % 12 < 6 ? 0 : 1);
    const top = y - 26 + hop + (sit ? 3 : 0) + (low ? 7 : 0), X = x + sway;
    if (!sit) { c.fillStyle = 'rgba(28,41,68,.25)'; c.fillRect(x - 7, y - 1, 14, 3); }
    if (chair) { r(c, x - 7, y - 8, 14, 3, '#33456c'); r(c, x - 1, y - 5, 2, 7, '#33456c'); r(c, x - 6, y + 2, 12, 2, '#33456c'); }
    if (low) { r(c, x - 9, y - 4, 18, 4, pants); r(c, x - 10, y - 3, 3, 3, '#fff'); r(c, x + 7, y - 3, 3, 3, '#fff'); }
    else if (sit && !chair) { r(c, x - 5, top + 20, 10, 3, pants); r(c, x - 5, top + 22, 3, 5, pants); r(c, x + 2, top + 22, 3, 5, pants); }
    else if (!chair) { const k = p === 'dance' ? (m4 < 2 ? 1 : -1) : step; r(c, x - 5, top + 20, 4, 6 - (k > 0 ? 2 : 0), pants); r(c, x + 1, top + 20, 4, 6 - (k < 0 ? 2 : 0), pants); }
    r(c, X - 6, top + 11 + bob, 12, 10 - bob, S);
    const gear = R.gear?.[a.id] || {}, put = (o, w, h, gx, gy) => { const v = art(o); if (!v) return; if (f < 0) { c.save(); c.translate(gx + w, gy); c.scale(-1, 1); c.drawImage(v, 0, 0); c.restore(); } else c.drawImage(v, gx, gy); };
    if (gear.body) put(gear.body, 18, 17, X - 9, top + 10);
    const hy = top + bob, hx = X + (p === 'stretch' ? sway : 0);
    r(c, hx - 6, hy, 12, 11, skin); r(c, hx - 7, hy - 2, 14, 5, hr);
    if (back) r(c, hx - 7, hy, 14, a.long ? 13 : 9, hr);
    else {
      r(c, f > 0 ? hx - 7 : hx + 5, hy, 2, a.long ? 13 : 7, hr); if (a.long) r(c, f > 0 ? hx + 6 : hx - 7, hy, 1, 12, hr);
      const e = f > 0 ? 1 : -1, happy = ['hug', 'dance', 'high', 'smile', 'pillow'].includes(p);
      if (happy) [[-4, 1], [1, 1]].forEach(([k]) => { r(c, hx + k + e, hy + 6, 1, 1, '#1c2944'); r(c, hx + k + 1 + e, hy + 5, 1, 1, '#1c2944'); r(c, hx + k + 2 + e, hy + 6, 1, 1, '#1c2944'); });
      else if (p === 'love') { [-4, 1].forEach(k => { r(c, hx + k + e, hy + 4, 1, 2, '#ff4f7a'); r(c, hx + k + 2 + e, hy + 4, 1, 2, '#ff4f7a'); r(c, hx + k + 1 + e, hy + 5, 1, 2, '#ff4f7a'); }); }
      else if (p === 'cry') { [-3, 2].forEach(k => { r(c, hx + k + e, hy + 6, 2, 1, '#1c2944'); r(c, hx + k + e, hy + 7 + t % 4, 1, 2, '#6fc3f0'); }); }
      else if (p === 'angry') { [-3, 2].forEach(k => r(c, hx + k + e, hy + 5, 2, 2, '#1c2944')); r(c, hx - 4 + e, hy + 3, 2, 1, '#1c2944'); r(c, hx - 2 + e, hy + 4, 1, 1, '#1c2944'); r(c, hx + 3 + e, hy + 3, 2, 1, '#1c2944'); r(c, hx + 2 + e, hy + 4, 1, 1, '#1c2944'); }
      else if (t % 31) { r(c, hx - 3 + e, hy + 5, 2, 2, '#1c2944'); r(c, hx + 2 + e, hy + 5, 2, 2, '#1c2944'); }
      r(c, hx - 4 + e, hy + 8, 1, 1, '#e59a86'); r(c, hx + 4 + e, hy + 8, 1, 1, '#e59a86');
      const mouth = p === 'mic' ? [3, t % 3 ? 2 : 1] : p === 'eat' ? [2, m4 < 2 ? 1 : 2] : p === 'talk' ? (Math.floor(t / 6) % 2 === (f > 0 ? 0 : 1) ? [2, t % 3 ? 2 : 1] : null) : p === 'smile' ? [4, 2] : happy ? [2, 1] : p === 'cry' || p === 'angry' ? [2, 1] : null;
      if (mouth) r(c, hx - 1 + e, hy + 8, mouth[0], mouth[1], '#8e2f3b');
    }
    const ay = hy + 12, arm = (side, dy, h = 6) => { const ax = side < 0 ? X - 9 : X + 6; r(c, ax, ay + dy, 3, h, S); return ax; };
    const hand = (ax, yy) => r(c, ax, yy, 3, 2, skin);
    if (p === 'mic') { arm(1, 0, 4); r(c, X + 7, ay - 3, 3, 3, skin); r(c, X + 7, ay - 6, 3, 3, '#1c2944'); r(c, X + 8, ay - 3, 1, 3, '#5a6884'); hand(arm(-1, m4 < 2 ? -3 : 1, 5), ay + (m4 < 2 ? -5 : 0)); for (let i = 0; i < 3; i++) if ((t + i) % 4 < 2) r(c, X + 13 + i * 3, ay - 7 - i, 1, 4 + i * 2, '#fff'); }
    else if (p === 'work') { const u = m4 < 2; [-1, 1].forEach(s => arm(s, u ? -5 : 0)); r(c, X - 12, ay - (u ? 8 : -5), 8, 3, '#33456c'); r(c, X + 4, ay - (u ? 8 : -5), 8, 3, '#33456c'); }
    else if (p === 'read') { arm(-1, 0, 5); arm(1, 0, 5); r(c, X - 6, ay + 2, 12, 6, '#f1c453'); r(c, X, ay + 2, 1, 6, '#b88d24'); if (t % 20 < 2) r(c, X + 1, ay, 4, 3, '#fff'); }
    else if (p === 'tv') { arm(-1, 0, 5); arm(1, 0, 5); r(c, X - 2, ay + 1, 5, 7, '#1c2944'); r(c, X - 1, ay + 2, 3, 5, m8 < 4 ? '#a9e6ff' : '#e98aa4'); }
    else if (chair) { const k = p === 'desk' || t % 9 < 3 ? t % 2 : 0; arm(-1, -1 - k, 5); arm(1, -2 + k, 5); }
    else if (p === 'dance' || p === 'high') { const u = p === 'high' ? m8 < 4 : m4 < 2; hand(arm(-1, u ? -6 : 0), u ? ay - 8 : ay + 6); hand(arm(1, u && p === 'high' ? -6 : u ? 0 : -6), u && p === 'high' ? ay - 8 : u ? ay + 6 : ay - 8); }
    else if (p === 'stretch' || p === 'jump') { hand(arm(-1, -6), ay - 8); hand(arm(1, -6), ay - 8); }
    else if (p === 'wave') { arm(-1, 0); r(c, X + 6 + (m4 < 2 ? 0 : 2), ay - 5, 3, 6, S); hand(X + 6 + (m4 < 2 ? 0 : 3), ay - 7); }
    else if (p === 'hug') { r(c, f > 0 ? X + 3 : X - 9, ay + 1, 7, 3, S); r(c, f > 0 ? X + 9 : X - 10, ay + 1, 2, 3, skin); }
    else if (p === 'water') { arm(-f, 0); r(c, f > 0 ? X + 6 : X - 10, ay, 5, 3, S); const wx = f > 0 ? X + 10 : X - 17; r(c, wx, ay - 2, 7, 6, '#e8b23a'); r(c, f > 0 ? wx + 7 : wx - 3, ay - 1, 3, 2, '#e8b23a'); for (let i = 0; i < 3; i++) r(c, (f > 0 ? wx + 10 : wx - 4) + (i % 2), ay + 2 + ((t * 2 + i * 4) % 11), 1, 2, '#a9e6ff'); }
    else if (p === 'pillow') { const u = m8 < 4 === f > 0, px = f > 0 ? X + 5 : X - 16; arm(f, u ? -5 : 0, 5); r(c, px, u ? ay - 12 : ay - 2, 11, 8, '#fff'); r(c, px + 1, u ? ay - 11 : ay - 1, 9, 6, '#dfe7f3'); if (m8 === 4 || m8 === 0) for (let i = 0; i < 4; i++) r(c, X + f * (14 + i * 3), ay - 8 + (i * 5) % 11, 2, 1, '#fff'); }
    else if (p === 'sweep') { const k = [0, 3, 6, 3][Math.floor(t / 2) % 4]; arm(-1, 0, 5); arm(1, 0, 5); for (let i = 0; i < 18; i++) r(c, X + 7 + Math.round(i * k / 18), ay - 4 + i, 1, 1, '#d9b27c'); r(c, X + 4 + k, y - 1, 8, 3, '#f1c453'); if (k === 6) r(c, X + 15, y - 2, 2, 1, '#fff'); }
    else if (p === 'putt') { const k = t % 24, sw = k < 8 ? -Math.floor(k / 3) : k < 11 ? 3 : 1; r(c, X - 5, ay + 1, 10, 3, S); r(c, X - 2, ay + 4, 4, 2, skin); for (let i = 0; i < 9; i++) r(c, X + Math.round(sw * i / 5), ay + 5 + i, 1, 1, '#dfe3ea'); r(c, X + sw * 2 - 1, y - 1, 5, 2, '#5a6884'); const bx = k < 9 ? 6 : Math.min(38, 6 + (k - 9) * 4); if (bx < 38) r(c, x + bx, y, 2, 2, '#fff'); r(c, x + 36, y, 6, 2, '#1c2944'); r(c, x + 39, y - 14, 1, 14, '#fff'); r(c, x + 40, y - 14, 6, 4, '#d8344f'); }
    else if (low) { arm(-1, 0, 5); arm(1, 0, 5); }
    else { arm(-1, step > 0 ? 1 : 0, 7); arm(1, step < 0 ? 1 : 0, 7); if (p === 'talk' && m8 < 4) hand(f > 0 ? X + 8 : X - 11, ay + 1); if (p === 'out') r(c, X + 5, ay + 7, 6, 6, '#c4603c'); }
    if (gear.head) { a.tall = Math.max(0, (art(gear.head)?.height || 0) - 18); put(gear.head, 22, 18, hx - 11, hy - 6 - a.tall); if (back) r(c, hx - 6, hy + 4, 12, a.long ? 9 : 5, hr); } else a.tall = 0;
    if (gear.hand) { const v = art(gear.hand); if (v) put(gear.hand, v.width, v.height, Math.round(X + 9 * f - v.width / 2), ay + 9 - v.height); }
    if (p === 'eat') { r(c, x - 5, y - 1, 10, 3, '#fff'); r(c, x - 4, y - 3, 8, 2, '#f1c453'); if (t % 6 < 3) r(c, x + 1, y - 7, 1, 3, '#fff'); }
    const e = a.wow > tick ? ['bang'] : !a.moving && EMO[p];
    if (e && (a.wow > tick || t % 22 < 14)) icon(e[Math.floor(t / 22) % e.length], hx + 9, hy - 3 - (t % 22 < 14 ? Math.floor((t % 22) / 4) : 0));
  }

  const spotOf = (a, act) => {
    const o = k => off(k), g = { desk: 20, watch: 20, mic: 20, eat: 14, read: -18, tv: -18, stretch: 24, work: 24, out: -20, sleep: 0 }[act];
    const same = g === undefined ? 0 : [...actors.values()].filter(b => b !== a && spotGroup(b.act) === spotGroup(act) && b.order < a.order).length; a.lane = same;
    const n = (g || 0) * same;
    switch (act) {
      case 'desk': case 'watch': return [66 + o('desk')[0] + n, 122 + o('desk')[1] + 4 * same];
      case 'mic': return [104 + n, 138]; case 'eat': return [172 + o('table')[0] + n, 158 + o('table')[1]];
      case 'read': case 'tv': return [276 + o('sofa')[0] + n, 128 + o('sofa')[1]];
      case 'stretch': case 'work': return [100 + o('mat')[0] + n, 180 + o('mat')[1]];
      case 'sleep': return [184 + o('bed')[0], 104 + o('bed')[1] + 6]; case 'out': return [292 + n, 170];
      case 'water': return [212 + o('plant')[0], 118 + o('plant')[1]]; case 'look': return [136 + (a.seed % 3) * 10, 106]; case 'putt': return [40, 160 + (a.seed % 2) * 20];
      case 'sweep': return [70 + 60 * Math.abs(((tick / 60 + a.seed) % 2) - 1) * 2, 150]; case 'dance': return [226 + (a.seed % 2) * 22, 172]; case 'sit': return [206 + (a.seed % 2) * 8, 152]; default: return null;
    }
  };
  const spotGroup = k => ({ watch: 'desk', tv: 'read', work: 'stretch' }[k] || k);

  // 14초마다 다음 행동. 서버 시각과 이름만으로 정해지므로 두 사람이 같은 장면을 본다.
  function decide() {
    const T = now(), slot = Math.floor(T / SLOT), list = [...actors.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
    list.forEach(a => {
      const o = R.do?.[a.id], live = o && o.act !== 'stop' && T - o.at < (o.sec || 45) * 1e3 && T - o.at > -5e3; a.pair = null; a.order2 = live ? o.act : null;
      const z = rnd(slot * 131 + a.n);
      if (live) a.next = o.act;
      else if (['mic', 'watch', 'sleep', 'out'].includes(a.pose)) a.next = a.pose;
      else if (a.pose !== 'roam' && z < .55) a.next = a.pose;
      else { a.next = FREE[Math.floor(rnd(slot * 977 + a.n * 3) * FREE.length)]; if (a.next === 'water' && !shown('plant')) a.next = 'walk'; }
    });
    const want = list.find(a => ['hug', 'high', 'talk', 'pillow'].includes(a.order2));
    const free = list.filter(a => a === want || ((!a.order2 || a.order2 === want?.order2) && (want ? a.pose !== 'out' : !['mic', 'watch', 'sleep', 'out'].includes(a.pose))));
    if (free.length > 1 && (want || rnd(slot * 53) < .34)) {
      const i = want ? free.indexOf(want) : slot % free.length, a = free[i], b = free[(i + 1) % free.length], act = want ? want.order2 : PAIR[Math.floor(rnd(slot * 17) * PAIR.length)], px = 128 + Math.floor(rnd(slot * 5) * 3) * 50, g = act === 'hug' ? 6 : act === 'high' ? 9 : act === 'pillow' ? 15 : 12;
      a.next = b.next = act; a.pair = [px - g, 146, 1]; b.pair = [px + g, 146, -1];
    } else if (want) want.next = 'wave';
    list.forEach(a => {
      if (a.act !== a.next || a.slot !== slot) { a.act = a.next; a.slot = slot; }
      const o = R.do?.[a.id]; a.goal = a.pair || (a.order2 && Number.isFinite(o?.x) && [o.x, Math.max(100, o.y)]) || spotOf(a, a.act) || (['jump', 'wave', 'smile', 'love', 'cry', 'angry'].includes(a.act) ? a.goal || [150, 150] : [56 + rnd(slot * 7 + a.n) * 200, 134 + rnd(slot * 11 + a.n) * 54]);
    });
  }
  function move(a) {
    const [tx, ty] = a.goal, dx = tx - a.x, dy = ty - a.y, d = Math.hypot(dx, dy), v = 3.4;
    if (still || d <= v) { a.x = tx; a.y = ty; a.moving = false; if (a.pair) a.dir = a.pair[2]; else if (a.act === 'water') a.dir = 1; else if (a.act === 'sweep') a.moving = false; }
    else { a.moving = !(a.act === 'sweep' && d < 12); a.x += dx / d * v; a.y += dy / d * v; if (Math.abs(dx) > 1) a.dir = dx > 0 ? 1 : -1; }
  }
  function item(it) {
    const s = it.cv, t = tick + it.n, z = it.s; let x = it.x, y = it.y, flip = false;
    if (it.act === 'wander') { // 돌아다니는 동물: 이것도 서버 시각으로
      const T = now() / 1000 / 9 + it.n % 50, k = Math.floor(T), u = Math.min(1, (T - k) * 2.2), p = i => [40 + rnd(i * 31 + it.n) * 240, 132 + rnd(i * 37 + it.n) * 64], A = p(k), B = p(k + 1);
      x = A[0] + (B[0] - A[0]) * u; y = A[1] + (B[1] - A[1]) * u - (u < 1 && t % 4 < 2 ? 1 : 0); flip = B[0] > A[0];
    } else if (it.act === 'bob') y -= Math.round(Math.abs(Math.sin(t / 3)) * 5); else if (it.act === 'sway') x += Math.round(Math.sin(t / 7) * 1.4);
    const w = s.width * z, h = s.height * z, px = Math.round(x - w / 2), py = Math.round(y - h);
    if (flip) { c.save(); c.translate(px + w, py); c.scale(-1, 1); c.drawImage(s, 0, 0, w, h); c.restore(); } else c.drawImage(s, px, py, w, h);
    it.nowY = y;
  }
  function weather() {
    const w = R.weather; if (!w) return;
    if (w === 'snow' || w === 'rain') { c.save(); c.beginPath(); c.rect(119, 17, 56, 40); c.clip(); for (let i = 0; i < 26; i++) { const v = w === 'snow' ? 1 : 5, x = 119 + (rnd(i) * 60 + (w === 'snow' ? Math.sin((tick + i * 9) / 8) * 3 : 0)) % 58, y = 17 + (rnd(i + 99) * 40 + tick * v) % 42; r(c, x, y, 1, w === 'snow' ? 1 : 4, w === 'snow' ? '#fff' : '#a9d4ee'); } if (w === 'snow') r(c, 119, 54, 56, 3, '#fff'); c.restore(); r(c, 146, 17, 2, 40, col('curtain')); r(c, 119, 36, 56, 2, col('curtain')); return; }
    for (let i = 0; i < 34; i++) { const x = (rnd(i) * W + Math.sin((tick + i * 13) / 10) * 8 + W) % W, y = (rnd(i + 50) * H + tick * (1 + (i % 3) * .5)) % H; if (w === 'heart') { if (i < 16) icon('heart', x | 0, y | 0); } else if (w === 'petal') r(c, x, y, 2 + (tick + i) % 2, 2, i % 2 ? '#f7b6cb' : '#fbd6e2'); else r(c, x, y, 2, 1 + (tick + i) % 3, ['#e8476a', '#f7c948', '#5ab0e8', '#5fc9b4', '#fff'][i % 5]); }
  }
  function frame() {
    tick++; decide(); paintBg(); c.drawImage(bg, 0, 0);
    if (!R.weather || !['snow', 'rain'].includes(R.weather)) { r(c, 146, 17, 2, 40, col('curtain')); r(c, 119, 36, 56, 2, col('curtain')); } else weather();
    const list = [...actors.values()]; list.forEach(move);
    [...sprites.values()].filter(i => i.y < FLOOR + 6 && i.act !== 'wander').forEach(item);
    desk(list.some(a => !a.moving && (a.act === 'watch' || a.act === 'desk')));
    const lay = [...list.map(a => ({ y: a.act === 'sleep' && !a.moving ? 0 : a.y, f: () => person(a) })), { y: 160.5 + off('table')[1] + 9, f: table }, ...[...sprites.values()].filter(i => i.y >= FLOOR + 6 || i.act === 'wander').map(i => ({ y: i.act === 'wander' ? i.nowY || i.y : i.y + (i.y <= 162 && i.y >= 158 ? 12 : 0), f: () => item(i) }))];
    lay.sort((a, b) => a.y - b.y).forEach(l => l.f());
    if (R.weather && !['snow', 'rain'].includes(R.weather)) weather();
    if (R.light === 'off') { c.fillStyle = 'rgba(8,12,40,.58)'; c.fillRect(0, 0, W, H); if (shown('monitor') && (R.tv || list.some(a => !a.moving && a.act === 'watch'))) { c.fillStyle = 'rgba(169,230,255,.16)'; c.fillRect(24, 74, 90, 64); c.fillRect(38, 74, 62, 46); } }
    place();
  }
  function place() {
    const taken = [], vw = canvas.parentElement.clientWidth;
    [...actors.values()].sort((a, b) => a.x - b.x).forEach(a => {
      const lying = a.act === 'sleep' && !a.moving, [bx, by] = off('bed');
      const px = ox + (lying ? 170 + bx : a.x) * scale, py = oy + (lying ? 78 + by : a.y - 31 - (a.tall ? a.tall + 3 : 0) - (a.act === 'jump' ? 8 : 0)) * scale, w = a.el.offsetWidth, h = a.el.offsetHeight;
      let x = Math.min(Math.max(6, px - w / 2), vw - w - 6), y = Math.max(54, py - h);
      for (const t of taken) if (x < t.x + t.w && x + w > t.x && y < t.y + t.h && y + h > t.y) y = Math.max(54, t.y - h - 4);
      taken.push({ x, y, w, h }); a.el.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`;
    });
  }
  function fit() {
    const b = canvas.parentElement, w = b.clientWidth, h = b.clientHeight; if (!w || !h) return;
    scale = Math.max(w / W, h / H); ox = (w - W * scale) / 2; oy = h - H * scale;
    if (W * scale > w) ox = Math.max(w - W * scale, Math.min(0, -(150 * scale - w / 2)));
    Object.assign(canvas.style, { width: W * scale + 'px', height: H * scale + 'px', transform: `translate(${ox}px,${oy}px)` }); frame();
  }
  const run = () => { clearInterval(timer); if (!document.hidden) timer = setInterval(frame, 125); };
  let order = 0;
  new ResizeObserver(fit).observe(canvas.parentElement);
  document.addEventListener('visibilitychange', run); run();

  return {
    // people: [{id, name, me, pose, text}]
    sync(people) {
      const seen = new Set();
      for (const p of people) {
        seen.add(p.id); let a = actors.get(p.id);
        if (!a) {
          const n = hash(p.id), el = document.createElement('div'); el.className = 'av' + (p.me ? ' me' : '');
          el.innerHTML = '<div class="wrap"><div class="b"><span></span></div></div><div class="n"></div>'; layer.append(el);
          a = { id: p.id, n: n % 100000, x: p.me ? 104 : 292, y: p.me ? 138 : 170, dir: 1, seed: n % 30, order: p.me ? -1 : order++, lane: 0, act: 'walk', goal: [150, 150], wow: 0, el, me: p.me, long: !p.me }; actors.set(p.id, a);
        }
        a.pose = p.pose; this.dress(a);
        a.el.querySelector('.n').textContent = p.name; a.el.querySelector('.b span').textContent = p.text || ''; a.el.querySelector('.wrap').hidden = !p.text;
      }
      for (const [id, a] of actors) if (!seen.has(id)) { a.el.remove(); actors.delete(id); }
      frame();
    },
    dress(a) { const w = R.wear?.[a.id] || {}; a.shirt = w.shirt || (a.me ? '#c93562' : SHIRTS[a.n % SHIRTS.length]); a.hair = w.hair || (a.me ? '#1f1c22' : HAIR[(a.n >> 4) % HAIR.length]); },
    decorate(room) {
      R = room || {}; const items = R.items || {};
      for (const id of [...sprites.keys()]) if (!items[id]) sprites.delete(id);
      for (const [id, it] of Object.entries(items)) { const k = it.px + it.pal, old = sprites.get(id); sprites.set(id, { x: +it.x || 160, y: +it.y || 170, act: it.act, s: Math.min(3, Math.max(1, it.s | 0 || 1)), n: hash(id) % 10000, k, cv: old?.k === k ? old.cv : parse(it) }); }
      actors.forEach(a => this.dress(a)); frame();
    },
    wow(from) { actors.forEach(a => { if (a.id !== from && a.act !== 'sleep') a.wow = tick + 14; }); },
  };
}
