// 架空データ。人物・学籍番号・練習項目はすべて作り物。
// 本人が持っている級。並び順がそのまま上下を表す。
export const KYU = ['無級', '初級', '1級', '2級', '3級', '4級', '5級', '6級', '7級', '8級'];

// 分野・STEP・技・チェックポイント（すべて試作用の作り物）
// [分野, STEP, 見出し, 1級までに必要か, [[技, [チェックポイント…]]…]]
const PLAN = [
  ['スケーティング', 1, '氷に慣れよう', true, [
    ['氷上での立ち方・転び方', ['安全に転べる', '手をつかずに立ち上がれる']],
    ['両足滑走', ['膝を軽く曲げている', '10メートル進める', '目線が前を向いている']],
    ['プロウストップ', ['ハの字に開ける', '狙った位置で止まれる']]]],
  ['スケーティング', 2, '両足滑走ができたら始めよう', true, [
    ['片足滑走', ['右足で3秒保てる', '左足で3秒保てる', '姿勢がまっすぐ']],
    ['両足ターン', ['止まらずに向きを変えられる', '回ったあとにふらつかない']],
    ['Tストップ', ['後ろ足を直角に添えられる', 'まっすぐ止まれる', '止まったあと2秒保てる']]]],
  ['スケーティング', 3, '片足滑走ができたら始めよう', true, [
    ['フォアクロス', ['右回りで5回続けられる', '左回りで5回続けられる']],
    ['バックスケーティング', ['後方を確認できる', 'リンクの短辺を滑れる']],
    ['スリーターン', ['右足で3回できる', '左足で3回できる', '抜けの姿勢を保てる']]]],
  ['スケーティング', 4, '', false, [
    ['バッククロス', ['右回りで5回続けられる', '左回りで5回続けられる']],
    ['ホッケーストップ', ['右向きで止まれる', '左向きで止まれる']]]],
  ['ジャンプ', 1, '両足滑走ができたら始めよう', true, [
    ['両足ジャンプ', ['両足で同時に跳べる', '両足で安定して降りられる']],
    ['スリージャンプ', ['前向きに踏み切れる', '後ろ向きに片足で降りられる', '3秒流れを保てる']]]],
  ['ジャンプ', 2, 'スリージャンプができたら始めよう', false, [
    ['シングルサルコウ', ['踏切のエッジが正しい', '片足で降りられる']],
    ['シングルトウループ', ['トウを使って踏み切れる', '流れを保って降りられる']]]],
];
export const STEPS = PLAN.map(([field, step, note, goal]) => ({ field, step, note, goal }));
export const SKILLS = PLAN.flatMap(([field, step, , , list]) => list.map(([title, points]) => ({ field, step, title, points })))
  .map((s, i) => ({ id: 's' + (i + 1), ...s, active: true, points: s.points.map((text, k) => [`s${i + 1}p${k + 1}`, text]) }));

const FAMILY = ['青氷', '白滑', '銀盤', '冬野', '雪沢', '氷室', '霜田', '北澄', '凪原', '星川'];
const GIVEN = ['ひかる', 'あおい', 'つばさ', 'みなと', 'ゆずき', 'かえで'];
const DAY = 864e5;
const ago = d => Date.now() - d * DAY;

// 学年の数字の代わりに使う、OB・OGの枠（1つの枠で、学年の区別はしない）
export const OBOG = 9;

// 現役50名（うち管理者2）とOB・OG3名。学籍番号は先頭ゼロを含む文字列。
export const USERS = Array.from({ length: 53 }, (_, i) => ({
  id: 'u' + (i + 1),
  studentNo: '00' + String(90001 + i),
  name: FAMILY[i % 10] + ' ' + GIVEN[Math.floor(i / 10)],
  grade: i >= 50 ? OBOG : i < 8 ? 4 - (i % 2) : (i % 4) + 1,
  kyu: i >= 50 ? [2, 5, 7][i - 50] : i === 8 ? 1 : i < 8 ? 6 - (i % 2) : [i % 3 ? 0 : 1, 1 + (i % 2), 2 + (i % 2), 3][i % 4],
  role: i < 2 ? 'admin' : 'member',
  status: i === 49 ? 'suspended' : 'active',
}));

// 進み具合。0 まだ、1 練習中、2 チェック待ち、3 できた
export const PROGRESS = {}, CHECKS = {}, EVENTS = [];
const ORDER = [...SKILLS].sort((a, b) => a.step - b.step);
const set = (u, s, state, at, by) => s.points.forEach(([p]) => { PROGRESS[u + ':' + p] = state; if (state === 3) (CHECKS[u] ??= {})[p] = { at, actor: by }; });
USERS.forEach((u, i) => {
  if (u.id === 'u9') return;
  const done = i >= 8 && i < 50 ? (i * 7) % 11 : 13, next = ORDER[done];
  ORDER.slice(0, done).forEach((s, k) => set(u.id, s, 3, ago(20 + done - k), u.id === 'u51' ? 'u52' : 'u51'));
  if (i >= 8 && i < 49 && i % 3) {
    set(u.id, next, 2);
    EVENTS.push({ at: ago(1 + (i % 5)), actor: u.id, target: u.id, skill: next.id, action: `チェックを依頼（${next.points.length}件）` });
  }
});

// 部員の画面で最初に見せる人（u9）は、コメントのある途中経過にする。
const find = title => SKILLS.find(s => s.title === title), demo = 'u9';
['氷上での立ち方・転び方', '両足滑走', 'プロウストップ', '片足滑走', '両足ジャンプ'].map(find).forEach((s, i) => {
  set(demo, s, 3, ago(60 - i * 6), 'u3');
  EVENTS.push({ at: ago(60 - i * 6), actor: 'u3', target: demo, skill: s.id, action: `チェック（${s.points.length}件）`, comment: i === 3 ? '左右とも安定しています。次はターンへ。' : '' });
});
const turn = find('両足ターン'), stop = find('Tストップ');
PROGRESS[`${demo}:${turn.points[0][0]}`] = 3; CHECKS[demo][turn.points[0][0]] = { at: ago(3), actor: 'u3' };
PROGRESS[`${demo}:${turn.points[1][0]}`] = 1;
set(demo, stop, 2);
EVENTS.push(
  { at: ago(1), actor: demo, target: demo, skill: stop.id, action: 'チェックを依頼（3件）' },
  { at: ago(3), actor: 'u3', target: demo, skill: turn.id, action: 'チェック（1件）・差戻し（1件）', comment: '回ったあと、もう少し軸を保ちましょう。' },
  { at: ago(4), actor: demo, target: demo, skill: turn.id, action: 'チェックを依頼（2件）' },
);
