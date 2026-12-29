// 도트 방. 초당 8장만 그리고, 탭이 가려지면 멈춘다.
const W = 320, H = 216, FLOOR = 92;
const SPOT = {
  desk: [66, 122], mic: [104, 134], table: [172, 158], sofa: [262, 128],
  mat: [112, 172], bed: [184, 104], door: [292, 170],
};
export const POSES = [
  ['sleep', /잠|자는|잘게|자러|취침|졸|낮잠|누워|누웠|쉬는|쉴|sleep/i],
  ['eat', /밥|먹|식사|점심|저녁|아침|커피|카페|간식|라면|치킨|술|맥주|요리|설거지/],
  ['work', /운동|헬스|러닝|달리기|요가|필라테스|스트레칭|산책|골프|연습장|청소|빨래/],
  ['read', /공부|책|독서|시험|숙제|강의|수업/],
  ['tv', /넷플|유튜브|영화|드라마|티비|tv|게임|폰|통화|전화|수다/i],
  ['desk', /일하|업무|회사|근무|회의|작업|야근|컴퓨터|서류|출근/],
  ['out', /외출|나가|나왔|운전|이동|버스|지하철|택시|약속|퇴근|가는 중|쇼핑|병원|미용실/],
];
const GO = { desk: 'desk', watch: 'desk', mic: 'mic', sleep: 'bed', eat: 'table', work: 'mat', read: 'sofa', tv: 'sofa', out: 'door' };
export const poseOf = t => (POSES.find(p => p[1].test(t || '')) || ['roam'])[0];
const SHIRTS = ['#2c9170', '#7b5cc4', '#d08a1c', '#2f7fb8', '#b8506e', '#5f7f2c'];
const HAIR = ['#4a2f22', '#2a2326', '#7a4a26', '#59333c'];

export function createRoom(canvas, layer) {
  const c = canvas.getContext('2d');
  const actors = new Map();
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let tick = 0, scale = 1, ox = 0, oy = 0, timer = 0;
  const bg = document.createElement('canvas'); bg.width = W; bg.height = H;
  let bgHour = -1;
  const r = (g, x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x | 0, y | 0, w, h); };

  function paintBg() {
    const h = new Date().getHours(); if (h === bgHour) return; bgHour = h;
    const g = bg.getContext('2d'), night = h < 6 || h >= 19, dusk = h === 18 || h === 6;
    r(g, 0, 0, W, FLOOR, night ? '#5a6c94' : '#8fa9c9');
    for (let x = 0; x < W; x += 16) r(g, x, 0, 1, FLOOR, night ? '#546589' : '#87a1c2');
    r(g, 0, FLOOR - 5, W, 5, night ? '#3f4e72' : '#6a84a8');
    r(g, 0, FLOOR, W, H - FLOOR, night ? '#94603d' : '#b9794a');
    for (let y = FLOOR, i = 0; y < H; y += 12, i++) {
      r(g, 0, y, W, 1, night ? '#7d4f31' : '#a2663b');
      for (let x = (i % 2) * 34; x < W; x += 68) r(g, x, y, 1, 12, night ? '#7d4f31' : '#a2663b');
    }
    // 창문: 실제 시각의 하늘
    r(g, 116, 14, 62, 46, '#f3f0e6');
    r(g, 119, 17, 56, 40, night ? '#16224a' : dusk ? '#f0a077' : '#bfe3f5');
    if (night) { r(g, 158, 22, 8, 8, '#f7e9b0'); r(g, 156, 21, 6, 6, '#16224a'); [[126, 24], [136, 38], [148, 28], [168, 44], [130, 48]].forEach(p => r(g, p[0], p[1], 1, 1, '#fff')); }
    else { r(g, 126, 26, 16, 4, '#fff'); r(g, 130, 23, 8, 3, '#fff'); r(g, 154, 36, 14, 4, '#fff'); }
    r(g, 146, 17, 2, 40, '#f3f0e6'); r(g, 119, 36, 56, 2, '#f3f0e6');
    // 책장
    r(g, 14, 22, 34, 3, '#6f4630'); r(g, 14, 42, 34, 3, '#6f4630');
    ['#c93562', '#f1c453', '#2c9170', '#f3f0e6', '#2f7fb8', '#7b5cc4'].forEach((k, i) => { r(g, 16 + i * 5, 12 + (i % 3), 4, 10 - (i % 3), k); r(g, 40 - i * 4, 33 + (i % 2), 3, 9 - (i % 2), k); });
    // 액자
    r(g, 226, 18, 26, 20, '#6f4630'); r(g, 228, 20, 22, 16, '#dff0e4'); r(g, 228, 30, 22, 6, '#5da271'); r(g, 241, 23, 1, 9, '#fff'); r(g, 242, 23, 5, 3, '#c93562');
    // 문
    r(g, 286, 34, 28, FLOOR - 34, '#6f4630'); r(g, 289, 37, 22, FLOOR - 37, '#8b5a3c'); r(g, 305, 64, 3, 3, '#f1c453');
    // 러그
    r(g, 142, 146, 74, 34, '#dfe7f3'); r(g, 145, 149, 68, 28, '#c4d2e8');
    // 매트
    r(g, 88, 168, 44, 16, '#7b5cc4'); r(g, 90, 170, 40, 12, '#8f72d2');
    // 침대
    r(g, 160, 78, 60, 30, '#6f4630'); r(g, 162, 80, 56, 22, '#fff'); r(g, 178, 80, 40, 24, '#e98aa4'); r(g, 178, 80, 3, 24, '#f7c0ce'); r(g, 164, 83, 11, 14, '#e6ecf6');
    // 소파
    r(g, 236, 98, 54, 16, '#2c7f86'); r(g, 236, 112, 54, 14, '#3a99a0'); r(g, 232, 104, 7, 24, '#236a70'); r(g, 287, 104, 7, 24, '#236a70'); r(g, 262, 112, 1, 12, '#2c7f86');
    // 화분
    r(g, 226, 88, 6, 7, '#c4603c'); r(g, 224, 78, 4, 9, '#3f8a57'); r(g, 229, 75, 4, 12, '#4fa06a');
  }
  function desk(front, on) {
    if (!front) { r(c, 44, 78, 48, 22, '#1c2944'); r(c, 46, 80, 44, 17, on ? (tick % 6 < 3 ? '#a9e6ff' : '#98dcf8') : '#33456c'); if (on) for (let i = 0; i < 4; i++) r(c, 49, 83 + i * 3, 10 + ((tick * 3 + i * 11) % 26), 1, '#1c5f80'); r(c, 65, 100, 6, 4, '#1c2944'); }
    if (!front) { r(c, 32, 103, 74, 6, '#8a5636'); r(c, 32, 109, 74, 3, '#6f4630'); r(c, 34, 112, 4, 18, '#6f4630'); r(c, 100, 112, 4, 18, '#6f4630'); r(c, 56, 102, 24, 2, '#f3f0e6'); r(c, 88, 97, 5, 6, '#c93562'); }
  }
  function table() { r(c, 158, 160, 42, 5, '#8a5636'); r(c, 158, 165, 42, 2, '#6f4630'); r(c, 161, 167, 3, 11, '#6f4630'); r(c, 194, 167, 3, 11, '#6f4630'); }

  function person(a) {
    const x = Math.round(a.x), y = Math.round(a.y), t = tick + a.seed, p = a.moving ? 'walk' : a.pose, f = a.dir;
    const skin = '#f2c6a0', S = a.shirt, hr = a.hair, pants = '#2c3a5e';
    if (p === 'sleep') { // 이불 밖으로 얼굴만
      const bx = 164, by = 84 + (a.lane % 2) * 2;
      r(c, bx, by, 11, 11, skin); r(c, bx - 1, by - 2, 6, 13, hr); r(c, bx + 6, by + 3, 1, 2, '#1c2944'); r(c, bx + 6, by + 7, 1, 2, '#1c2944');
      const z = Math.floor(t / 4) % 3; c.fillStyle = '#fff';
      for (let i = 0; i <= z; i++) { const s = 3 + i, zx = 176 + i * 6, zy = 74 - i * 7; r(c, zx, zy, s, 1, '#fff'); r(c, zx, zy + s - 1, s, 1, '#fff'); for (let k = 1; k < s - 1; k++) r(c, zx + s - 1 - k, zy + k, 1, 1, '#fff'); }
      return;
    }
    const sit = p === 'read' || p === 'tv' || p === 'desk' || p === 'watch', back = p === 'desk' || p === 'watch';
    const step = p === 'walk' ? (t % 4 < 2 ? 1 : -1) : 0;
    const bob = p === 'work' ? [0, -3, -5, -3][t % 4] : (t % 12 < 6 ? 0 : 1);
    const top = y - 26 + (p === 'work' ? bob : 0) + (sit ? 3 : 0);
    if (!sit) { c.fillStyle = 'rgba(28,41,68,.25)'; c.fillRect(x - 7, y - 1, 14, 3); }
    if (back) { r(c, x - 7, y - 8, 14, 3, '#33456c'); r(c, x - 1, y - 5, 2, 7, '#33456c'); r(c, x - 6, y + 2, 12, 2, '#33456c'); }
    // 다리
    if (sit && !back) { r(c, x - 5, top + 20, 10, 3, pants); r(c, x - 5, top + 22, 3, 5, pants); r(c, x + 2, top + 22, 3, 5, pants); }
    else if (!back) { r(c, x - 5, top + 20, 4, 6 - (step > 0 ? 2 : 0), pants); r(c, x + 1, top + 20, 4, 6 - (step < 0 ? 2 : 0), pants); }
    // 몸
    r(c, x - 6, top + 11 + (p === 'work' ? 0 : bob), 12, 10 - (p === 'work' ? 0 : bob), S);
    // 머리
    const hy = top + (p === 'work' ? 0 : bob);
    r(c, x - 6, hy, 12, 11, skin);
    r(c, x - 7, hy - 2, 14, 5, hr);
    if (back) r(c, x - 7, hy, 14, 9, hr);
    else {
      r(c, f > 0 ? x - 7 : x + 5, hy, 2, a.long ? 13 : 7, hr); if (a.long) r(c, f > 0 ? x + 6 : x - 7, hy, 1, 12, hr);
      const blink = t % 31 === 0, e = f > 0 ? 1 : -1;
      if (!blink) { r(c, x - 3 + e, hy + 5, 2, 2, '#1c2944'); r(c, x + 2 + e, hy + 5, 2, 2, '#1c2944'); }
      r(c, x - 4 + e, hy + 8, 1, 1, '#e59a86'); r(c, x + 4 + e, hy + 8, 1, 1, '#e59a86');
      if (p === 'mic') r(c, x - 1 + e, hy + 8, 3, t % 3 ? 2 : 1, '#8e2f3b');
      if (p === 'eat') r(c, x - 1 + e, hy + 8, 2, t % 4 < 2 ? 1 : 2, '#8e2f3b');
    }
    // 팔과 소품
    const ay = hy + 12;
    if (p === 'mic') { r(c, x + 6, ay, 3, 4, S); r(c, x + 7, ay - 3, 3, 3, skin); r(c, x + 7, ay - 6, 3, 3, '#1c2944'); r(c, x + 8, ay - 3, 1, 3, '#5a6884'); r(c, x - 9, ay + (t % 4 < 2 ? -3 : 1), 3, 5, S); r(c, x - 10, ay + (t % 4 < 2 ? -5 : 0), 3, 2, skin); for (let i = 0; i < 3; i++) if ((t + i) % 4 < 2) r(c, x + 13 + i * 3, ay - 7 - i, 1, 4 + i * 2, '#fff'); }
    else if (p === 'work') { const up = t % 4 < 2; r(c, x - 9, ay - (up ? 5 : 0), 3, 6, S); r(c, x + 6, ay - (up ? 5 : 0), 3, 6, S); r(c, x - 12, ay - (up ? 8 : -5), 8, 3, '#33456c'); r(c, x + 4, ay - (up ? 8 : -5), 8, 3, '#33456c'); }
    else if (p === 'read') { r(c, x - 8, ay, 3, 5, S); r(c, x + 5, ay, 3, 5, S); r(c, x - 6, ay + 2, 12, 6, '#f1c453'); r(c, x, ay + 2, 1, 6, '#b88d24'); }
    else if (p === 'tv') { r(c, x - 8, ay, 3, 5, S); r(c, x + 5, ay, 3, 5, S); r(c, x - 2, ay + 1, 5, 7, '#1c2944'); r(c, x - 1, ay + 2, 3, 5, t % 8 < 4 ? '#a9e6ff' : '#e98aa4'); }
    else if (back) { const k = p === 'desk' || t % 9 < 3 ? t % 2 : 0; r(c, x - 9, ay - 1 - k, 3, 5, S); r(c, x + 6, ay - 2 + k, 3, 5, S); }
    else { r(c, x - 8, ay + (step > 0 ? 1 : 0), 3, 7, S); r(c, x + 5, ay + (step < 0 ? 1 : 0), 3, 7, S); if (p === 'out') r(c, x + 5, ay + 7, 6, 6, '#c4603c'); }
  }
  const food = a => { if (!a.moving && a.pose === 'eat') { r(c, a.x - 5, a.y - 1, 10, 3, '#fff'); r(c, a.x - 4, a.y - 3, 8, 2, '#f1c453'); if (tick % 6 < 3) r(c, a.x + 1, a.y - 7, 1, 3, '#fff'); } };

  function target(a) {
    const spot = GO[a.pose];
    if (spot) {
      const same = [...actors.values()].filter(b => b !== a && GO[b.pose] === spot && b.order < a.order).length;
      a.lane = same;
      const s = SPOT[spot], gap = { sofa: -18, mat: 24, table: 14, door: -20, mic: 20, desk: 20, bed: 0 }[spot];
      return [s[0] + gap * same, s[1] + (spot === 'desk' ? 4 * same : 0)];
    }
    if (tick > a.until) { a.goal = [112 + Math.random() * 150, 134 + Math.random() * 52]; a.until = tick + 50 + Math.random() * 110; }
    return a.goal;
  }
  function move(a) {
    const [tx, ty] = target(a), dx = tx - a.x, dy = ty - a.y, d = Math.hypot(dx, dy), v = 3;
    if (still || d <= v) { a.x = tx; a.y = ty; a.moving = false; }
    else { a.moving = true; a.x += dx / d * v; a.y += dy / d * v; if (Math.abs(dx) > 1) a.dir = dx > 0 ? 1 : -1; }
  }
  function frame() {
    tick++; paintBg(); c.drawImage(bg, 0, 0);
    const list = [...actors.values()]; list.forEach(move);
    desk(false, list.some(a => !a.moving && (a.pose === 'watch' || a.pose === 'desk')));
    let tabled = false;
    list.sort((a, b) => a.y - b.y).forEach(a => {
      if (!tabled && a.y > 170) { table(); tabled = true; }
      person(a);
    });
    if (!tabled) table();
    list.forEach(food); place();
  }
  function place() {
    const taken = [], vw = canvas.parentElement.clientWidth;
    [...actors.values()].sort((a, b) => a.x - b.x).forEach(a => {
      const lying = a.pose === 'sleep' && !a.moving;
      const px = ox + (lying ? 170 : a.x) * scale, py = oy + ((lying ? 80 : a.y - 31)) * scale;
      const w = a.el.offsetWidth, h = a.el.offsetHeight;
      let x = Math.min(Math.max(6, px - w / 2), vw - w - 6), y = Math.max(54, py - h);
      for (const t of taken) if (x < t.x + t.w && x + w > t.x && y < t.y + t.h && y + h > t.y) y = Math.max(54, t.y - h - 4);
      taken.push({ x, y, w, h });
      a.el.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`;
    });
  }
  function fit() {
    const b = canvas.parentElement, w = b.clientWidth, h = b.clientHeight;
    scale = Math.max(w / W, h / H); ox = (w - W * scale) / 2; oy = h - H * scale;
    if (W * scale > w) ox = Math.max(w - W * scale, Math.min(0, -(150 * scale - w / 2)));
    Object.assign(canvas.style, { width: W * scale + 'px', height: H * scale + 'px', transform: `translate(${ox}px,${oy}px)` });
    frame();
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
        seen.add(p.id);
        let a = actors.get(p.id);
        if (!a) {
          const n = [...p.id].reduce((s, ch) => (s * 31 + ch.charCodeAt(0)) >>> 0, 7);
          const el = document.createElement('div'); el.className = 'av' + (p.me ? ' me' : '');
          el.innerHTML = '<div class="wrap"><div class="b"><span></span></div></div><div class="n"></div>'; layer.append(el);
          a = { x: p.me ? 104 : SPOT.door[0], y: p.me ? 134 : SPOT.door[1], dir: 1, seed: n % 30, order: p.me ? -1 : order++, until: 0, goal: [150, 160], lane: 0, el,
            shirt: p.me ? '#c93562' : SHIRTS[n % SHIRTS.length], hair: p.me ? '#1f1c22' : HAIR[(n >> 4) % HAIR.length], long: !p.me };
          actors.set(p.id, a);
        }
        a.pose = p.pose;
        a.el.querySelector('.n').textContent = p.name;
        a.el.querySelector('.b span').textContent = p.text || '';
        a.el.querySelector('.wrap').hidden = !p.text;
      }
      for (const [id, a] of actors) if (!seen.has(id)) { a.el.remove(); actors.delete(id); }
      frame();
    },
  };
}
