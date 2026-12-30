// 本物の保存先（Apps Script）との通信。app.html から開いたときだけ使う。
// 権限の判定はすべてサーバー側で行う。画面側の判定は、待たせずに表示するためのもの。
import { API } from './config.js';
import { db, OBOG } from './store.js';

export const on = document.documentElement.hasAttribute('data-live');
const KEY = 'skate-club-token';
let token = '';
try { token = (on && localStorage.getItem(KEY)) || ''; } catch { /* 保存できない端末では、毎回ログインする */ }
const keep = t => { token = t; try { t ? localStorage.setItem(KEY, t) : localStorage.removeItem(KEY); } catch { /* 同上 */ } };
export const signedIn = () => !!token;

const NETWORK = '通信できませんでした。電波を確かめて、もう一度お試しください。';
export async function call(action, data = {}) {
  const sent = token, stop = new AbortController(), t = setTimeout(() => stop.abort(), 45000);
  let r;
  try {
    // 秘密は本文だけで送り、URLには付けない
    const res = await fetch(API, { method: 'POST', body: JSON.stringify({ action, token, ...data }), credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', signal: stop.signal });
    r = await res.json();
  } catch { throw Object.assign(new Error(NETWORK), { code: 'network' }); } finally { clearTimeout(t); }
  if (r.ok) return r;
  if (r.code === 'auth' && sent === token) keep('');
  throw Object.assign(new Error(r.error), { code: r.code });
}

const gradeIn = g => (g === 'OB・OG' ? OBOG : +g);
export const gradeOut = g => (+g === OBOG ? 'OB・OG' : String(g));
const event = ([at, actor, target, skill, action, comment]) => ({ at, actor, target, skill, action, comment });

const known = new Set(); // だれがチェックしたかを読み込み済みの人

// サーバーの返事を、画面が使う形に入れ替える
function fill(d) {
  if (d.v !== 2) throw new Error('Google側のコードが古いままです。管理者に知らせてください。');
  db.skills = d.skills; db.steps = d.steps;
  db.users = d.users.map(u => ({ role: 'member', status: 'active', ...u, grade: gradeIn(u.grade), ...(u.id === d.me ? { no: d.no, role: d.role } : {}) })).map(({ no, p, ...u }) => ({ ...u, studentNo: no || '' }));
  db.progress = {};
  const pids = d.skills.flatMap(s => s.points.map(p => p[0]));
  d.users.forEach(u => pids.forEach((pid, i) => { db.progress[u.id + ':' + pid] = +u.p[i]; }));
  const seen = new Set();
  db.events = [...d.events, ...(d.log || [])].filter(e => { const k = JSON.stringify(e); return !seen.has(k) && seen.add(k); }).map(event);
  db.checks = {}; known.clear();
  return db.users.find(u => u.id === d.me);
}
async function enter(action, data) { const r = await call(action, data); keep(r.token); return fill(r.data); }

const random = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
export const login = (no, pw) => enter('login', { no, pw });
export const redeem = (no, code, pw) => enter('redeem', { no, code, pw, mix: random() });
// 読み込む間に操作があったら、古い内容で上書きしない
export const load = async (fresh = () => true) => { const r = await call('load'); return fresh() ? fill(r.data) : null; };
// 変更して、最新の内容を1回の通信で受け取る
export const apply = async (action, v) => fill((await call(action, v)).data);
export const password = async (old, pw) => keep((await call('password', { old, pw })).token);
export async function logout() { const t = token; keep(''); if (t) await call('logout', { token: t }).catch(() => {}); }
export async function member(id) {
  if (known.has(id)) return;
  const got = Object.fromEntries((await call('member', { id })).checks.map(([p, at, by]) => [p, { at, actor: by }]));
  db.checks[id] = { ...got, ...db.checks[id] }; known.add(id);
}
