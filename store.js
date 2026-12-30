// 試作用の仮の保存場所（メモリ上だけ。再読み込みで元に戻る）。
// ここの権限チェックは画面の動きを示すためのもの。
// 本物の権限チェックは、フェーズ1でサーバー側（Apps Script）に置く。
import { SKILLS, STEPS, USERS, PROGRESS, CHECKS, EVENTS, KYU, OBOG } from './data.js';

export { OBOG };
export const db = { skills: SKILLS, steps: STEPS, users: USERS, progress: PROGRESS, checks: CHECKS, events: EVENTS };

export const user = id => db.users.find(u => u.id === id);
export const skill = id => db.skills.find(s => s.id === id);

// 登録済みの分野を、最初に出てくる順に並べる
export const fields = () => [...new Set(db.skills.map(s => s.field))];
export const stepsOf = field => [...new Set(db.skills.filter(s => s.field === field).map(s => s.step))].sort((a, b) => a - b);
export const stepInfo = (field, step) => db.steps.find(s => s.field === field && s.step === step) || { field, step, note: '', goal: false };
export const activeSkills = () => db.skills.filter(s => s.active);
// 1級までに必要な技（管理者が範囲を決めるまでは空）
export const goalSkills = () => activeSkills().filter(s => stepInfo(s.field, s.step).goal);

// チェックポイントの状態：0 まだ、1 練習中、2 チェック待ち、3 できた
export const pointState = (uid, pid) => db.progress[uid + ':' + pid] || 0;
export const inState = (uid, s, ...st) => s.points.map(p => p[0]).filter(pid => st.includes(pointState(uid, pid)));
export function statusOf(uid, s) {
  const st = s.points.map(p => pointState(uid, p[0]));
  return st.every(x => x === 3) ? 'done' : st.includes(2) ? 'pending' : st.some(x => x) ? 'doing' : 'todo';
}

// 達成率は、チェックポイントの数で計算する
export function rate(uid, list = activeSkills()) {
  const all = list.flatMap(s => s.points), done = all.filter(p => pointState(uid, p[0]) === 3).length;
  return { done, total: all.length, pct: all.length ? Math.floor(done / all.length * 100) : null };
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

const setAll = (uid, pids, st, by) => pids.forEach(pid => {
  db.progress[uid + ':' + pid] = st;
  if (st === 3) (db.checks[uid] ??= {})[pid] = { at: Date.now(), actor: by };
});
const CHANGED = '状態が変わっています。画面を確認してください。';

export function request(actor, sid, pids) {
  if (!pids.length) fail('チェックしてほしいポイントを選んでください。');
  if (pids.some(p => pointState(actor.id, p) > 1)) fail(CHANGED);
  setAll(actor.id, pids, 2);
  log(actor, actor.id, `チェックを依頼（${pids.length}件）`, { skill: sid });
}
export function withdraw(actor, sid) {
  const wait = inState(actor.id, skill(sid), 2);
  if (!wait.length) fail(CHANGED);
  setAll(actor.id, wait, 1);
  log(actor, actor.id, `依頼を取り下げ（${wait.length}件）`, { skill: sid });
}
// できたポイント（pass）と、差し戻すポイント（back）をまとめて記録する
export function review(actor, uid, sid, pass, back, comment) {
  if (!canCheck(actor, user(uid))) fail('チェックできるのは、自分より学年も級も下の人だけです。');
  if (![...pass, ...back].length || [...pass, ...back].some(p => pointState(uid, p) !== 2)) fail('この依頼はすでに処理されています。');
  comment = comment.trim();
  if (back.length && !comment) fail('できていないポイントがあるときは、コメントを書いてください。');
  setAll(uid, pass, 3, actor.id); setAll(uid, back, 1);
  log(actor, uid, [pass.length && `チェック（${pass.length}件）`, back.length && `差戻し（${back.length}件）`].filter(Boolean).join('・'), { skill: sid, comment });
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

const same = (a, b) => a.field === b.field && a.step === b.step && a.title === b.title;
const needStep = s => { if (!db.steps.some(x => x.field === s.field && x.step === s.step)) db.steps.push({ field: s.field, step: s.step, note: '', goal: false }); };
const newId = () => 'k' + crypto.randomUUID();

// 入力された行を、前のチェックポイントと対応させる。同じ文、または同じ位置の行は、記録を引き継ぐ。
export function matchPoints(old, texts) {
  const left = new Map(old.map(([id, text], i) => [i, { id, text }])), out = texts.map(text => ({ text }));
  out.forEach(p => { for (const [i, o] of left) if (o.text === p.text) { p.id = o.id; left.delete(i); break; } });
  if (old.length === texts.length) out.forEach((p, i) => { if (!p.id && left.has(i)) { p.id = left.get(i).id; left.delete(i); } });
  return out;
}
export function saveSkill(actor, sid, { field, step, title, points }) {
  needAdmin(actor);
  const v = { field, step, title };
  if (!field || !title || !points.length) fail('分野・技の名前・チェックポイントを入力してください。');
  if (!Number.isInteger(step) || step < 0 || step > 99) fail('STEPは0〜99の数字で入力してください。');
  if (db.skills.some(s => s.id !== sid && same(s, v))) fail('同じSTEPに、同じ名前の技があります。');
  v.points = points.map(p => [p.id || newId(), p.text]);
  if (sid) Object.assign(skill(sid), v); else db.skills.push({ id: sid = newId(), active: true, ...v });
  needStep(v);
  log(actor, null, '技を保存', { skill: sid });
}
export function toggleSkill(actor, sid) {
  needAdmin(actor);
  const s = skill(sid); s.active = !s.active;
  log(actor, null, s.active ? '技を有効化' : '技を無効化', { skill: sid });
}
export function moveSkill(actor, sid, dir) {
  needAdmin(actor);
  const l = db.skills, i = l.findIndex(s => s.id === sid);
  let j = i + dir;
  while (l[j] && (l[j].field !== l[i].field || l[j].step !== l[i].step)) j += dir;
  if (!l[j]) return;
  [l[i], l[j]] = [l[j], l[i]];
  log(actor, null, '技を並べ替え', { skill: sid });
}
export function setStep(actor, field, step, note) { needAdmin(actor); stepInfo(field, step).note = note.trim(); log(actor, null, `${field} STEP ${step}の見出しを変更`); }
export function setGoal(actor, field, step) { needAdmin(actor); db.steps.filter(s => s.field === field).forEach(s => { s.goal = s.step <= step; }); log(actor, null, `${field}で1級までに必要な範囲を変更`); }

function csvRows(text) {
  const rows = [[]]; let cell = '', q = false;
  text = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const sep = text.includes('\t') ? '\t' : ','; // 表計算から貼り付けると、タブ区切りになる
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
  return rows.map(r => r.map(c => c.replace(/\s+/g, ' ').trim())).filter(r => r.some(Boolean));
}

// チェック表（STEP・番号・項目名・番号・チェックポイント…）をそのまま読み取る。
// 見出しの行から列の位置を見つけ、「できた？」より右の列は使わない。
export function readTable(field, text) {
  field = field.trim();
  if (!field || field.length > 20) fail('分野は1〜20文字で入力してください。');
  const rows = csvRows(text), top = rows.findIndex(r => r.includes('STEP') && r.includes('チェックポイント'));
  if (top < 0) fail('「STEP」「項目名」「チェックポイント」と書かれた見出しの行も、一緒にコピーしてください。');
  const cs = rows[top].indexOf('STEP'), ct = rows[top].indexOf('項目名'), cp = rows[top].indexOf('チェックポイント');
  if (ct < 0 || cp <= ct + 1) fail('見出しは、左から「STEP」「項目名」「番号」「チェックポイント」の順にしてください。');
  const steps = [], errors = [], seen = new Set(db.skills.filter(s => s.field === field).map(s => s.step + '\n' + s.title));
  let step = null, now = null;
  for (const r of rows.slice(top + 1)) {
    const no = r[cs] || '', title = r[ct] || '', point = r[cp] || '';
    if (/^\d{1,2}$/.test(no)) {
      step = steps.find(s => s.step === +no); now = null;
      if (!step) steps.push(step = { step: +no, note: '', skills: [] });
    } else if (no) errors.push(`STEPの列に、数字ではない「${no}」があります。`);
    if (!title && !point) continue;
    if (!step) { errors.push(`「${title || point}」の前に、STEPの番号がありません。`); continue; }
    if (!/^\d+$/.test(r[cp - 1] || '')) { // 番号のない行は、STEPの見出し
      if (title || !now) step.note = [step.note, title, point].filter(Boolean).join(' '); else errors.push(`STEP ${step.step}「${point}」に番号がありません。`);
      continue;
    }
    if (title) {
      now = { title, points: [] }; step.skills.push(now);
      const key = step.step + '\n' + title;
      if (seen.has(key)) errors.push(`STEP ${step.step}「${title}」は、同じ名前の技があります。`);
      seen.add(key);
      if (title.length > 100) errors.push(`STEP ${step.step}「${title.slice(0, 20)}…」の名前が、100文字を超えています。`);
    }
    if (!now) errors.push(`STEP ${step.step}「${point}」の技の名前がありません。`);
    else if (!point || point.length > 200) errors.push(`STEP ${step.step}「${now.title}」に、空か200文字を超えるチェックポイントがあります。`);
    else now.points.push(point);
  }
  const skills = steps.flatMap(s => s.skills), points = skills.reduce((n, s) => n + s.points.length, 0);
  skills.filter(s => s.points.length > 30).forEach(s => errors.push(`「${s.title}」のチェックポイントが30個を超えています。`));
  if (!skills.length && !errors.length) fail('技が見つかりません。');
  return { field, steps, errors, count: skills.length, points };
}
export function importTable(actor, t) {
  needAdmin(actor);
  t.steps.forEach(s => {
    needStep({ field: t.field, step: s.step });
    if (s.note) stepInfo(t.field, s.step).note ||= s.note;
    s.skills.forEach(k => db.skills.push({ id: newId(), field: t.field, step: s.step, title: k.title, active: true, points: k.points.map(p => [newId(), p]) }));
  });
  log(actor, null, `${t.field}の技を${t.count}個まとめて追加`);
}

export const ROLE = { member: '部員', sub: '副管理者', admin: '管理者' };
