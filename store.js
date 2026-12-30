// 試作用の仮の保存場所（メモリ上だけ。再読み込みで元に戻る）。
// ここの権限チェックは画面の動きを示すためのもの。
// 本物の権限チェックは、フェーズ1でサーバー側（Apps Script）に置く。
import { SKILLS, USERS, PROGRESS, EVENTS, LEVELS, KYU, OBOG } from './data.js';

export { OBOG };
export const db = { skills: SKILLS, users: USERS, progress: PROGRESS, events: EVENTS };

export const user = id => db.users.find(u => u.id === id);
export const skill = id => db.skills.find(s => s.id === id);
export const statusOf = (uid, sid) => db.progress[uid + ':' + sid] || 'todo';
export const activeSkills = () => db.skills.filter(s => s.active);

// 登録済みのカテゴリを、最初に出てくる順に並べる
export const categories = () => [...new Set(db.skills.map(s => s.category))];

export function rate(uid, list = activeSkills()) {
  const done = list.filter(s => statusOf(uid, s.id) === 'done').length;
  return { done, total: list.length, pct: list.length ? Math.round(done / list.length * 100) : null };
}

const fail = m => { throw new Error(m); };
const isAdmin = a => a.status === 'active' && a.role === 'admin';
export const GRADES = [1, 2, 3, 4, OBOG];
export const gradeName = g => (g === OBOG ? 'OB・OG' : g + '年');

// チェックできる人：
//   OB・OG … 自分以外の全員
//   現役   … 自分より学年も級も下の現役だけ（同期・上の学年・同じ級・上の級は不可。管理者も同じ）
// チェックの状況を見られる人：利用中の全員
export const canCheck = (a, t) => a.status === 'active' && t.status === 'active' && a.id !== t.id &&
  (a.grade === OBOG || (t.grade !== OBOG && a.grade > t.grade && a.kyu > t.kyu));
export const checkersOf = t => db.users.filter(a => canCheck(a, t));
const needAdmin = a => isAdmin(a) || fail('管理者だけが操作できます。');
const log = (actor, target, action, extra = {}) =>
  db.events.push({ at: Date.now(), actor: actor.id, target, action, ...extra });

const MEMBER_MOVES = { start: ['todo', 'doing', '練習を開始'], apply: ['doing', 'pending', 'チェックを依頼'], withdraw: ['pending', 'doing', '依頼を取り下げ'] };

export function memberMove(actor, sid, move) {
  const [from, to, label] = MEMBER_MOVES[move];
  if (actor.status !== 'active') fail('このアカウントは停止中です。');
  if (statusOf(actor.id, sid) !== from) fail('状態が変わっています。画面を確認してください。');
  db.progress[actor.id + ':' + sid] = to;
  log(actor, actor.id, label, { skill: sid });
}

export function review(actor, uid, sid, ok, comment) {
  if (!canCheck(actor, user(uid))) fail('チェックできるのは、自分より学年も級も下の人だけです。');
  if (statusOf(uid, sid) !== 'pending') fail('この依頼はすでに処理されています。');
  comment = comment.trim();
  if (!ok && !comment) fail('差戻しの理由をコメントに書いてください。');
  db.progress[uid + ':' + sid] = ok ? 'done' : 'doing';
  log(actor, uid, ok ? 'チェック' : '差戻し', { skill: sid, comment });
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

export function addUser(actor, { studentNo, name, grade, kyu }) {
  needAdmin(actor);
  studentNo = studentNo.trim(); name = name.trim();
  if (!/^[0-9A-Za-z]{4,12}$/.test(studentNo)) fail('学籍番号は半角英数字4〜12文字で入力してください。');
  if (!name || name.length > 40) fail('氏名は1〜40文字で入力してください。');
  if (db.users.some(u => u.studentNo === studentNo)) fail('この学籍番号は登録済みです。');
  const u = { id: 'n' + crypto.randomUUID(), studentNo, name, grade: +grade, kyu: +kyu, role: 'member', status: 'active' };
  db.users.push(u);
  log(actor, u.id, '部員を登録');
  return u;
}

export function updateUser(actor, uid, { role, status, kyu, grade }) {
  needAdmin(actor);
  const u = user(uid);
  if (actor.id === uid && ((role && role !== u.role) || status || (kyu !== undefined && +kyu !== u.kyu) || (grade !== undefined && +grade !== u.grade))) fail('自分の役割・学年・級・利用状態は変更できません。');
  if (kyu !== undefined && !KYU[+kyu]) fail('級を選んでください。');
  if (grade !== undefined && !GRADES.includes(+grade)) fail('学年を選んでください。');
  if (kyu !== undefined && +kyu !== u.kyu) { log(actor, uid, `級を「${KYU[u.kyu]}」から「${KYU[+kyu]}」に変更`); u.kyu = +kyu; }
  if (role && role !== u.role) { log(actor, uid, `役割を「${ROLE[u.role]}」から「${ROLE[role]}」に変更`); u.role = role; }
  if (grade !== undefined && +grade !== u.grade) { log(actor, uid, `学年を「${gradeName(u.grade)}」から「${gradeName(+grade)}」に変更`); u.grade = +grade; }
  if (status) { u.status = status; log(actor, uid, status === 'active' ? '利用を再開' : '利用を停止'); }
}

export function saveSkill(actor, sid, v) {
  needAdmin(actor);
  const title = v.title.trim();
  if (!title) fail('項目名を入力してください。');
  if (!v.category) fail('カテゴリを入力してください。');
  if (db.skills.some(s => s.id !== sid && s.category === v.category && s.title === title)) fail('同じカテゴリに、同じ名前の項目があります。');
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
  const sep = text.split('\n')[0].includes('\t') ? '\t' : ','; // 表計算から貼り付けると、タブ区切りになる
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"' && !cell) q = true;
    else if (c === sep) { rows.at(-1).push(cell); cell = ''; }
    else if (c === '\n') { rows.at(-1).push(cell); cell = ''; rows.push([]); }
    else cell += c;
  }
  rows.at(-1).push(cell);
  if (q) fail('引用符（"）が閉じられていません。');
  return rows.map(r => r.map(c => c.trim())).filter(r => r.some(Boolean));
}

// 1件でも誤りがあれば何も取り込まない。先に確認結果だけを返す。
const HEAD = ['カテゴリ', '段階', '項目名', '説明'];
export function checkCsv(text) {
  const rows = csvRows(text);
  if (!rows.length || HEAD.some((h, i) => rows[0][i] !== h) || rows[0].slice(4).some(Boolean)) fail('1行目は、左から「カテゴリ」「段階」「項目名」「説明」にしてください。');
  if (rows.length < 2) fail('取り込む項目がありません。');
  const known = categories();
  const seen = new Set(db.skills.map(s => s.category + '\n' + s.title));
  return rows.slice(1).map((r, i) => {
    const [category, level, title, description = ''] = r, key = category + '\n' + title;
    const error = r.length < 3 || r.slice(4).some(Boolean) ? '列の数が違います'
      : !category || category.length > 20 ? 'カテゴリは1〜20文字です'
      : !LEVELS.includes(level) ? '段階は「' + LEVELS.join('」「') + '」のどれかです'
      : !title ? '項目名がありません'
      : title.length > 60 ? '項目名は60文字までです'
      : description.length > 300 ? '説明は300文字までです'
      : r.some(c => /^[=+\-@]/.test(c)) ? '先頭に使えない記号があります'
      : seen.has(key) ? '同じ項目があります' : '';
    seen.add(key);
    return { row: i + 1, category, level, title, description, error, fresh: !error && !known.includes(category) };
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

export const ROLE = { member: '部員', sub: '副管理者', admin: '管理者' };
