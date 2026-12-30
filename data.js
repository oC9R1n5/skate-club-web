// 架空データ。人物・学籍番号・練習項目はすべて作り物。
export const CATEGORIES = ['基礎滑走', 'ストップ', 'ターン', 'スピン', 'ジャンプ'];
// 練習項目がどの級を目指すものか（項目の割り振りは仮）
export const LEVELS = ['初級まで', '1級まで', '2級以降'];
// 本人が持っている級。並び順がそのまま上下を表す。
export const KYU = ['無級', '初級', '1級', '2級', '3級', '4級', '5級', '6級', '7級', '8級'];

// [ID, カテゴリ, 段階, 項目名, 説明, 前提項目ID, 資料名]
export const SKILLS = [
  ['b1', '基礎滑走', '初級まで', '氷上での立ち方・転び方', '安全に転び、手をつかずに立ち上がる。', [], '安全の手引き'],
  ['b2', '基礎滑走', '初級まで', '両足滑走', '膝を軽く曲げ、両足で10メートル進む。', ['b1'], ''],
  ['b3', '基礎滑走', '初級まで', '片足滑走', '左右それぞれ3秒以上、片足で姿勢を保つ。', ['b2'], '片足滑走の姿勢'],
  ['b4', '基礎滑走', '1級まで', 'フォアクロス', '円に沿って、左右両方向で5回続ける。', ['b3'], ''],
  ['b5', '基礎滑走', '1級まで', 'バックスケーティング', '後方を確認しながら、リンクの短辺を滑る。', ['b3'], ''],
  ['b6', '基礎滑走', '2級以降', 'バッククロス', '円に沿って、左右両方向で5回続ける。', ['b4', 'b5'], ''],
  ['s1', 'ストップ', '初級まで', 'プロウストップ', 'ハの字に開いて、狙った位置で止まる。', ['b2'], ''],
  ['s2', 'ストップ', '1級まで', 'Tストップ', '後ろ足を直角に添えて、まっすぐ止まる。', ['b3', 's1'], ''],
  ['s3', 'ストップ', '2級以降', 'ホッケーストップ', '左右どちらの向きでも素早く止まる。', ['s2'], ''],
  ['t1', 'ターン', '初級まで', '両足ターン', '前向きから後ろ向きへ、止まらずに変わる。', ['b2'], ''],
  ['t2', 'ターン', '1級まで', 'スリーターン', 'フォアアウトから左右各3回、軌跡を確認する。', ['b3', 't1'], 'スリーターンの軌跡'],
  ['t3', 'ターン', '1級まで', 'モホーク', '足を替えながら、前向きから後ろ向きへ変わる。', ['b4', 'b5'], ''],
  ['t4', 'ターン', '2級以降', 'ロッカー・カウンター', 'エッジを変えずに、軌跡の向きを変える。', ['t2'], ''],
  ['p1', 'スピン', '初級まで', '両足スピン', '軸を保って3回転する。', ['t1'], ''],
  ['p2', 'スピン', '1級まで', 'スタンドスピン', '片足で5回転し、姿勢を保って終える。', ['p1', 't2'], ''],
  ['p3', 'スピン', '2級以降', 'シットスピン', '腰を落とした姿勢で3回転する。', ['p2'], ''],
  ['j1', 'ジャンプ', '初級まで', '両足ジャンプ', '滑りながら跳び、両足で安定して降りる。', ['b2'], ''],
  ['j2', 'ジャンプ', '1級まで', 'スリージャンプ', '前向きに踏み切り、後ろ向きに片足で降りる。', ['t2', 'j1'], ''],
  ['j3', 'ジャンプ', '2級以降', 'シングルサルコウ', '踏切と着氷のエッジを正しく保つ。', ['j2'], ''],
  ['j4', 'ジャンプ', '2級以降', 'シングルトウループ', 'トウを使って踏み切り、流れを保って降りる。', ['j2'], ''],
].map(([id, category, level, title, description, prereq, material]) =>
  ({ id, category, level, title, description, prereq, material, active: true }));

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

export const PROGRESS = {};
export const EVENTS = [];
USERS.forEach((u, i) => {
  const active = i >= 8 && i < 49; // 練習の途中にいる部員
  const done = i >= 8 && i < 50 ? (i * 7) % 13 : 17;
  SKILLS.forEach((s, k) => {
    // 段階の低い項目から順に習得している状態を作る
    const rank = LEVELS.indexOf(s.level) * 100 + k;
    const pos = SKILLS.filter((t, m) => LEVELS.indexOf(t.level) * 100 + m < rank).length;
    const status = pos < done ? 'done'
      : pos === done && active && i % 3 !== 0 ? 'pending'
      : pos <= done + 2 ? 'doing' : 'todo';
    PROGRESS[u.id + ':' + s.id] = status;
    if (status === 'pending') EVENTS.push({ at: ago(1 + (i % 5)), actor: u.id, target: u.id, skill: s.id, action: 'チェックを依頼' });
  });
});

// 部員の画面で最初に見せる人（u9）は、コメントのある途中経過にする。
const demo = 'u9';
['b1', 'b2', 'b3', 's1', 't1', 'p1', 'j1', 'b4'].forEach((s, i) => {
  PROGRESS[demo + ':' + s] = 'done';
  EVENTS.push({ at: ago(60 - i * 6), actor: 'u3', target: demo, skill: s, action: 'チェック', comment: i === 7 ? '左右ともスムーズです。次はバックへ。' : '' });
});
SKILLS.forEach(s => {
  const k = demo + ':' + s.id;
  if (['b1', 'b2', 'b3', 's1', 't1', 'p1', 'j1', 'b4'].includes(s.id)) return;
  PROGRESS[k] = s.id === 's2' ? 'pending' : ['b5', 't2'].includes(s.id) ? 'doing' : 'todo';
});
for (let i = EVENTS.length - 1; i >= 0; i--) if (EVENTS[i].target === demo && EVENTS[i].action === 'チェックを依頼') EVENTS.splice(i, 1);
EVENTS.push(
  { at: ago(1), actor: demo, target: demo, skill: 's2', action: 'チェックを依頼' },
  { at: ago(3), actor: 'u3', target: demo, skill: 't2', action: '差戻し', comment: '右足は合格。左足の抜けをもう少し練習しましょう。' },
  { at: ago(4), actor: demo, target: demo, skill: 't2', action: 'チェックを依頼' },
);
