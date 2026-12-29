// 방 안에서 한 말을 바로 알아듣는 부분. 못 알아들은 부탁은 null과 함께 isRequest로 구분해 AI에게 넘긴다.
import { LIB } from './sprites.js?v=f9c6f642';
const COLOR = [
  ['#e23d3d', /빨강|빨간|뻘건|레드|붉은/], ['#ee8a2f', /주황|오렌지/], ['#f4cd3c', /노랑|노란|노랗|옐로/], ['#9ccf45', /연두/], ['#3f9d5a', /초록|녹색|그린/],
  ['#8cc8f0', /하늘색|하늘빛/], ['#24407e', /남색|네이비|곤색/], ['#3b74d6', /파랑|파란|파랗|블루/], ['#8a5fd0', /보라|퍼플/], ['#f28db0', /분홍|핑크/],
  ['#8a5a3a', /갈색|브라운|밤색/], ['#efe2c4', /베이지|아이보리|크림색/], ['#f5f6f8', /하양|하얀|하얗|흰|화이트/], ['#2b2d36', /검정|검은|까만|까맣|블랙/], ['#9aa1ad', /회색|그레이/], ['#5fc9b4', /민트|청록/], ['#d9ab3a', /금색|골드|황금/],
];
export const THINGS = {
  bedframe: /침대 ?(프레임|틀)/,
  sofa: /소파|쇼파|카우치/, curtain: /커튼|창문|창틀/, wall: /벽지|벽/, floor: /바닥|마루|장판/, rug: /러그|카펫|카페트|양탄자/, bed: /침대(?! ?(프레임|틀))|이불/, desk: /책상/, table: /테이블|식탁|탁자/,
  mat: /매트/, frame: /액자/, plant: /화분|식물/, shelf: /책장|선반/, monitor: /티비|텔레비전|tv|모니터|컴퓨터/i, door: /(?<!창)문(?=[을이은도 ]|색|짝|$)/,
};
const ADD = { cat: /고양이|냥이|야옹이/, dog: /강아지|멍멍이|댕댕이/, rabbit: /토끼/, tree: /트리/, cake: /케이크|케익/, balloon: /풍선/, flower: /꽃/, guitar: /기타(?![는은등])/, bear: /곰인형|곰돌이|인형/, ball: /축구공|공(?=[을 ]|$)/ };
const DO = [['talk', /옆(에|으로)/], ['hug', /안아|껴안|포옹|뽀뽀|키스/], ['dance', /춤|댄스/], ['high', /하이파이브/], ['jump', /점프|뛰어/], ['stretch', /스트레칭|체조/], ['sweep', /청소|쓸어/], ['putt', /퍼팅|골프 ?쳐|골프 ?해/], ['water', /물 ?(줘|주)/], ['sleep', /(잠|낮잠).*(자)|자러 가|누워/], ['eat', /먹어|먹자/], ['read', /책 ?읽어/], ['work', /운동해|운동하자/], ['wave', /인사|손 ?흔들/], ['sit', /앉아/], ['smile', /웃어|웃자|웃는|스마일/], ['any', /뭐 ?(좀|라도)? ?해 ?봐|머 ?(좀|라도)? ?해 ?봐|움직여|놀아/]];
const ASK = /(줘|주라|줄래|주세요|줍시다|해라|하라고|해봐|해 봐|켜|꺼|켜봐|바꿔|바꾸자|칠해|넣어|넣자|놔|놓자|치워|없애|빼|버려|만들어|만들자|데려와|데려오자|키우자|추가|그려|달아|걸어|옮겨|돌려놔|내리게|오게|춰|쳐|안아|움직여|놀아|앉아|웃어|누워|먹자|하자|흔들어|할래|갈래|볼래|앉을래|잘래)[\s!~.?ㅋㅎㅠ^]*$/;
const bare = t => t.trim().replace(/[\s,]*(이|저|야)?\s*[가-힣]{1,6}(야|아)[\s!~.]*$/, m => (/(아바타|상현|쭈댕|방|얘들|너희)/.test(m) ? '' : m));
export const isRequest = t => ASK.test(t.trim()) || ASK.test(bare(t)) || /(있었으면|했으면|하면) ?(좋겠|좋을)/.test(t);

// 아는 낱말만으로 된 말인지. 조금이라도 다른 뜻이 섞이면 AI가 판단하게 넘긴다.
const KNOWN = new RegExp([...COLOR.map(c => c[1].source), ...Object.values(THINGS).map(r => r.source), ...Object.values(ADD).map(r => r.source), ...DO.map(d => d[1].source), '춰|내리게|내려|오게|눈|비|벚꽃잎?|꽃잎|하트|폭죽|꽃가루|뿌려|날려|그치게|그만 ?내리|불|조명|전등|밤|낮|옷|셔츠|상의|머리', '색깔|색상|컬러|색', '#[0-9a-fA-F]{6}', '바꿔|바꾸|칠해|치워|없애|버려|넣어|놔|놓아|놓|달아|데려와|데려다|키우자|추가해?|만들어|갖다|돌려놔|꺼|끄|켜|빼|해봐|봐|해|하고|주라|줄래|주세요|줘|고', '원래대로|초기화|처음으로|다시|그리고|이제|좀|저거|이거|인지|여기|저기|크리스마스|귀여운|예쁜|한 ?마리|두 ?마리|마리|한 ?개|개|하나|아바타|얘들|너희|너|나|내|제|방|안에|안|의|말고|아니|알림왔어요', '으로|로|을|를|은|는|이|가|도|에|야|아'].join('|'), 'gi');
// 방 이야기인지. 상현의 말은 쭈댕에게 공유하려는 것이 대부분이라 이런 말만 AI에게 보낸다.
export const aboutRoom = t => isRequest(t) && !/[?？]\s*$/.test(t) || (Object.values(THINGS).some(r => r.test(t)) || /창밖|무늬|배경|원피스|모자|아바타/.test(t)) && /(로|으로|게|말고|처럼|색)[\s!~.]*$/.test(t);
function plain(t, names) {
  let s = t; for (const n of Object.keys(names).sort((a, b) => b.length - a.length)) s = s.split(n).join(' ');
  return !s.replace(KNOWN, '').replace(/[\s,.!?~^ㅋㅎㅠㅜ]/g, '');
}

export function command(text, { who, names, room }) {
  const patch = {}, t = text.trim(); let hit = false;
  if (!plain(t, names)) return null;
  if (!isRequest(t)) return null;
  const set = (k, v) => { patch[k] = v; hit = true; };
  if (/방.*(원래대로|처음으로|초기화)/.test(t)) return { c: null, hide: null, move: null, items: null, weather: null, light: null, sky: null, tv: null, wear: null };
  for (const s of t.split(/,|그리고|(?<=줘|꾸고|하고|끄고|켜고|놓고|우고|넣고)\s+/)) {
    if (!s.trim()) continue;
    const col = (s.match(/#[0-9a-fA-F]{6}/) || [])[0]?.toLowerCase() || (COLOR.find(c => c[1].test(s)) || [])[0];
    const things = Object.keys(THINGS).filter(k => THINGS[k].test(s));
    const named = Object.keys(names).find(n => n && s.includes(n)), on = /켜/.test(s), off = /꺼|끄/.test(s), gone = /치워|없애|빼|버려|떼/.test(s);
    if (/눈/.test(s) && /내리|오게|와|뿌려/.test(s)) { set('weather', 'snow'); continue; }
    if (/(^|\s)비/.test(s) && /내리|오게/.test(s)) { set('weather', 'rain'); continue; }
    if (/벚꽃|꽃잎/.test(s)) { set('weather', 'petal'); continue; }
    if (/하트/.test(s) && /뿌려|날려|내리/.test(s)) { set('weather', 'heart'); continue; }
    if (/폭죽|꽃가루|축하/.test(s)) { set('weather', 'confetti'); continue; }
    if (/그치게|그만 ?내리|날씨.*(맑|원래)/.test(s)) { set('weather', null); continue; }
    if (/(?<!이)불|조명|전등/.test(s) && (on || off)) { set('light', off ? 'off' : null); continue; }
    if (/(밤|낮)으로/.test(s)) { set('sky', /밤으로/.test(s) ? 'night' : 'day'); continue; }
    if (things.includes('monitor') && (on || off) && !col) { set('tv', on); continue; }
    if (col && /옷|셔츠|상의|머리/.test(s)) { set(`wear/${named ? names[named] : /너|네|니|상대/.test(s) ? Object.values(names).find(i => i !== who) || who : who}/${/머리/.test(s) ? 'hair' : 'shirt'}`, col); continue; }
    const cols = COLOR.flatMap(([v, re]) => [...s.matchAll(new RegExp(re.source, 'g'))].map(m => ({ i: m.index, v }))).sort((a, b) => a.i - b.i);
    if (cols.length > 1 && things.length) { // "소파 파란색 책상 까만색": 물건마다 바로 뒤에 나온 색
      const at = things.map(k => ({ k, i: s.search(THINGS[k]) }));
      for (const { k, i } of at) { const c = cols.find(c => c.i > i); if (!c) return null; set('c/' + k, c.v); if (room.hide?.[k]) set('hide/' + k, null); }
      continue;
    }
    if (col && things.length) { things.forEach(k => { set('c/' + k, col); if (room.hide?.[k]) set('hide/' + k, null); }); continue; }
    if (gone) {
      const its = Object.entries(room.items || {}).filter(([, i]) => i.name && s.includes(i.name)); its.forEach(([id]) => set('items/' + id, null));
      if (!its.length) for (const k in ADD) if (ADD[k].test(s)) Object.keys(room.items || {}).filter(id => id.startsWith(k + '-')).forEach(id => { set('items/' + id, null); its.push(id); });
      if (!its.length) things.forEach(k => k !== 'wall' && k !== 'floor' && set('hide/' + k, true));
      if (hit) continue;
    }
    if (things.length && /원래대로|돌려놔|다시/.test(s)) { things.forEach(k => { set('c/' + k, null); set('hide/' + k, null); set('move/' + k, null); }); continue; }
    if (!col && /넣어|달아|놔|놓|데려|키우|추가|만들|갖다|줘/.test(s) && !/처럼|모양|만한/.test(s)) {
      const k = Object.keys(ADD).find(k => ADD[k].test(s) && s.replace(ADD[k], '').replace(/[\s.!~ㅋㅎ]|방에|안에|여기|저기|우리|한|두|크리스마스|귀여운|예쁜|마리|개|하나|도|좀|를|을|넣어|달아|놔|놓아|놓자|데려와|데려다|키우자|추가해?|만들어|갖다|줘|주라|줄래|봐/g, '').length === 0);
      if (k) { const l = LIB[k], same = Object.keys(room.items || {}).filter(i => i.startsWith(k + '-')).length; set(`items/${k}-${Date.now().toString(36)}`, { name: l.name, px: l.px, pal: l.pal, act: l.act, x: (l.x || 60 + Math.floor(Math.random() * 180)) + same * 12, y: l.y, s: l.s || 1, at: Date.now() }); continue; }
    }
    const d = !things.length && !col && s.length < 30 && DO.find(x => x[1].test(s));
    if (d) { const other = Object.values(names).find(i => i !== who); const to = named ? names[named] : /너|넌|니가|아바타|아$|야!*$/.test(s) && other ? other : who; const acts = ['dance', 'jump', 'stretch', 'putt', 'sweep']; if (d[0] === 'any') Object.values(names).forEach(i => set('do/' + i, { act: acts[Math.floor(Math.random() * acts.length)], at: 0 })); else set('do/' + to, { act: d[0], at: 0 }); continue; }
    return null; // 한 토막이라도 모르면 통째로 AI에게
  }
  return hit ? patch : null;
}
