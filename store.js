// 試作用の仮の保存場所（メモリ上だけ。再読み込みで元に戻る）。
// ここの権限チェックは画面の動きを示すためのもの。
// 本物の権限チェックは、フェーズ1でサーバー側（Apps Script）に置く。
import { SKILLS, USERS, ASSIGNMENTS, PROGRESS, EVENTS, CATEGORIES, LEVELS } from './data.js';

export const db = { skills: SKILLS, users: USERS, assignments: ASSIGNMENTS, progress: PROGRESS, events: EVENTS };

export const user = id => db.users.find(u => u.id === id);
export const skill = id => db.skills.find(s => s.id === id);
export const statusOf = (uid, sid) => db.progress[uid + ':' + sid] || 'todo';
export const activeSkills = () => db.skills.filter(s => s.active);

export function rate(uid, list = activeSkills()) {
  const done = list.filter(s => statusOf(uid, s.id) === 'done').length;
  return { done, total: list.length, pct: list.length ? Math.round(done / list.length * 100) : null };
}

const fail = m => { throw new Error(m); };
const isAdmin = a => a.status === 'active' && a.role === 'admin';
export const canReview = (a, uid) =>
  a.status === 'active' && a.id !== uid && (a.role === 'admin' || (a.role === 'reviewer' && db.assignments[uid] === a.id));
const needAdmin = a => isAdmin(a) || fail('管理者だけが操作できます。');
const log = (actor, target, action, extra = {}) =>
  db.events.push({ at: Date.now(), actor: actor.id, target, action, ...extra });

const MEMBER_MOVES = { start: ['todo', 'doing', '練習を開始'], apply: ['doing', 'pending', '習得確認を申請'], withdraw: ['pending', 'doing', '申請を取り下げ'] };

export function memberMove(actor, sid, move) {
  const [from, to, label] = MEMBER_MOVES[move];
  if (actor.status !== 'active') fail('このアカウントは停止中です。');
  if (statusOf(actor.id, sid) !== from) fail('状態が変わっています。画面を確認してください。');
  db.progress[actor.id + ':' + sid] = to;
  log(actor, actor.id, label, { skill: sid });
}

export function review(actor, uid, sid, ok, comment) {
  if (!canReview(actor, uid)) fail('担当の部員だけ確認できます。');
  if (statusOf(uid, sid) !== 'pending') fail('この申請はすでに処理されています。');
  comment = comment.trim();
  if (!ok && !comment) fail('差戻しの理由をコメントに書いてください。');
  db.progress[uid + ':' + sid] = ok ? 'done' : 'doing';
  log(actor, uid, ok ? '承認' : '差戻し', { skill: sid, comment });
}

// 紛らわしい文字（0/O、1/I/L）を除いた12文字。
function code() {
  const abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', out = [];
  while (out.length < 12) { const b = crypto.getRandomValues(new Uint8Array(1))[0]; if (b < 248) out.push(abc[b % 31]); }
  return out.join('').replace(/(.{4})(?=.)/g, '$1-');
}
export const newCode = (actor, uid, label) => {
  needAdmin(actor);
  log(actor, uid, label);
  return { code: code(), expires: Date.now() + 72 * 36e5 };
};

export function addUser(actor, { studentNo, name, grade }) {
  needAdmin(actor);
  studentNo = studentNo.trim(); name = name.trim();
  if (!/^[0-9A-Za-z]{4,12}$/.test(studentNo)) fail('学籍番号は半角英数字4〜12文字で入力してください。');
  if (!name || name.length > 40) fail('氏名は1〜40文字で入力してください。');
  if (db.users.some(u => u.studentNo === studentNo)) fail('この学籍番号は登録済みです。');
  const u = { id: 'n' + crypto.randomUUID(), studentNo, name, grade: +grade, role: 'member', status: 'active' };
  db.users.push(u);
  log(actor, u.id, '部員を登録');
  return u;
}

export function updateUser(actor, uid, { role, reviewer, status }) {
  needAdmin(actor);
  const u = user(uid);
  if (actor.id === uid && ((role && role !== u.role) || status)) fail('自分の役割と利用状態は変更できません。');
  if (role && role !== u.role) { log(actor, uid, `役割を「${ROLE[u.role]}」から「${ROLE[role]}」に変更`); u.role = role; }
  if (reviewer !== undefined && reviewer !== (db.assignments[uid] || '')) { db.assignments[uid] = reviewer; log(actor, uid, '担当者を変更'); }
  if (status) { u.status = status; log(actor, uid, status === 'active' ? '利用を再開' : '利用を停止'); }
}

export function saveSkill(actor, sid, v) {
  needAdmin(actor);
  const title = v.title.trim();
  if (!title) fail('項目名を入力してください。');
  if (sid) { Object.assign(skill(sid), { ...v, title }); log(actor, null, '練習項目を編集', { skill: sid }); }
  else { const id = 'k' + crypto.randomUUID(); db.skills.push({ id, prereq: [], material: '', active: true, ...v, title }); log(actor, null, '練習項目を追加', { skill: id }); }
}
export function toggleSkill(actor, sid) {
  needAdmin(actor);
  const s = skill(sid); s.active = !s.active;
  log(actor, null, s.active ? '練習項目を有効化' : '練習項目を無効化', { skill: sid });
}
export function moveSkill(actor, sid, dir) {
  needAdmin(actor);
  const i = db.skills.findIndex(s => s.id === sid), cat = db.skills[i].category;
  let j = i + dir;
  while (db.skills[j] && db.skills[j].category !== cat) j += dir;
  if (!db.skills[j]) return;
  [db.skills[i], db.skills[j]] = [db.skills[j], db.skills[i]];
  log(actor, null, '練習項目を並べ替え', { skill: sid });
}

function csvRows(text) {
  const rows = [[]]; let cell = '', q = false;
  text = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"' && !cell) q = true;
    else if (c === ',') { rows.at(-1).push(cell); cell = ''; }
    else if (c === '\n') { rows.at(-1).push(cell); cell = ''; rows.push([]); }
    else cell += c;
  }
  rows.at(-1).push(cell);
  if (q) fail('引用符（"）が閉じられていません。');
  return rows.map(r => r.map(c => c.trim())).filter(r => r.some(Boolean));
}

// 1件でも誤りがあれば何も取り込まない。先に確認結果だけを返す。
export function checkCsv(text) {
  const rows = csvRows(text);
  if (!rows.length || rows[0].join() !== 'カテゴリ,段階,項目名,説明') fail('1行目は「カテゴリ,段階,項目名,説明」にしてください。');
  if (rows.length < 2) fail('取り込む項目がありません。');
  const seen = new Set(db.skills.map(s => s.category + '\n' + s.title));
  return rows.slice(1).map((r, i) => {
    const [category, level, title, description = ''] = r, key = category + '\n' + title;
    const error = r.length < 3 || r.length > 4 ? '列の数が違います'
      : !CATEGORIES.includes(category) ? 'カテゴリが未登録です'
      : !LEVELS.includes(level) ? '段階は初級・中級・上級のどれかです'
      : !title ? '項目名がありません'
      : r.some(c => /^[=+\-@]/.test(c)) ? '先頭に使えない記号があります'
      : seen.has(key) ? '同じ項目があります' : '';
    seen.add(key);
    return { row: i + 1, category, level, title, description, error };
  });
}
export function importCsv(actor, text) {
  needAdmin(actor);
  const rows = checkCsv(text);
  if (rows.some(r => r.error)) fail('誤りを直してから取り込んでください。');
  rows.forEach(({ category, level, title, description }) =>
    db.skills.push({ id: 'k' + crypto.randomUUID(), category, level, title, description, prereq: [], material: '', active: true }));
  log(actor, null, `CSVから${rows.length}項目を取り込み`);
  return rows.length;
}

export const ROLE = { member: '部員', reviewer: '承認者', admin: '管理者' };
