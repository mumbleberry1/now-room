import { firebaseConfig } from './config.js?v=7dbbe448';
const V = 'https://www.gstatic.com/firebasejs/13.5.1/';
export const dayKey = (t = Date.now()) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(t);

export async function connect() {
  const [{ initializeApp }, A, D] = await Promise.all([import(V + 'firebase-app.js'), import(V + 'firebase-auth.js'), import(V + 'firebase-database.js')]);
  const app = initializeApp(firebaseConfig), auth = A.getAuth(app), db = D.getDatabase(app);
  await auth.authStateReady();
  const uid = (auth.currentUser || (await A.signInAnonymously(auth)).user).uid;
  const at = p => D.ref(db, p);
  let offset = 0; D.onValue(at('.info/serverTimeOffset'), s => { offset = s.val() || 0; });
  const now = () => Date.now() + offset;
  return {
    uid, now,
    isSetUp: async () => (await D.get(at('setup/done'))).val() === true,
    setUp: (invite, owner) => D.update(at('/'), { 'secret/invite': invite, 'secret/owner': owner, 'setup/done': true }),
    join: code => D.set(at('members/' + uid), { code }),
    claim: key => D.set(at('owners/' + uid), { key }),
    watchDay: (day, cb) => D.onValue(D.query(at('log/' + day), D.orderByKey()), s => { const a = []; s.forEach(c => { a.push({ id: c.key, ...c.val() }); }); cb(a); }),
    watchDays: cb => D.onValue(at('days'), s => cb(Object.keys(s.val() || {}).sort())),
    watchMe: cb => D.onValue(at('me'), s => cb(s.val() || {})),
    watchPresence: cb => D.onValue(at('presence'), s => cb(s.val() || {})),
    enter(name, me, first) {
      const mine = D.push(at('presence/' + uid)); let state = { name, at: now(), ...(me ? { me: true } : {}), ...first };
      D.onValue(at('.info/connected'), async s => { if (!s.val()) return; await D.onDisconnect(mine).remove(); await D.set(mine, state); });
      return patch => { state = { ...state, ...patch }; return D.set(mine, state); };
    },
    say(name, text, me) {
      const t = now(), day = dayKey(t), id = String(t) + '-' + Math.random().toString(36).slice(2, 8), e = { uid, name, src: 'say', text, at: t, ...(me ? { me: true } : {}) };
      return D.update(at('/'), { [`log/${day}/${id}`]: e, [`days/${day}`]: true, ...(me ? { 'me/last': { src: 'say', text, at: t } } : {}) });
    },
    watchRoom: cb => D.onValue(at('room'), s => cb(s.val() || {})),
    watchAsks: cb => D.onValue(at('asks'), s => cb(Object.values(s.val() || {}))),
    decorate: patch => D.update(at('room'), Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, k.startsWith('do/') && v ? { ...v, at: now() } : v]))),
    ask: (name, text) => D.set(D.push(at('asks')), { uid, name, text, at: now() }),
    remove: (day, id) => D.remove(at(`log/${day}/${id}`)),
  };
}
