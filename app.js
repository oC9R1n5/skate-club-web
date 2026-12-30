import { CATEGORIES, LEVELS, KYU } from './data.js';
import * as S from './store.js';
import { API } from './config.js';

const $ = id => document.getElementById(id);
const { db, ROLE } = S;
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const when = t => new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(t);
const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;

const STATUS = {
  todo: ['未着手', 'M12 4a8 8 0 1 0 .01 0'],
  doing: ['練習中', 'M12 4a8 8 0 1 0 .01 0M12 8v8M8 12h8'],
  pending: ['チェック待ち', 'M12 4a8 8 0 1 0 .01 0M12 7v5l3 2'],
  done: ['習得済み', 'M5 12l5 5 9-10'],
};
const tag = s => `<span class="tag ${s}">${svg(STATUS[s][1])}${STATUS[s][0]}</span>`;
const bar = (pct, label) => `<span class="bar" role="progressbar" aria-label="${esc(label)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct ?? 0}"><i style="width:${pct ?? 0}%"></i></span>`;
const who = u => `${S.gradeName(u.grade)}・${KYU[u.kyu]}`;
const rateText = r => r.pct === null ? '未設定' : `${r.done} / ${r.total}項目`;
const options = (list, cur) => list.map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(cur) ? ' selected' : ''}>${esc(t)}</option>`).join('');
const empty = t => `<p class="empty">${t}</p>`;

const PAGES = {
  home: ['ホーム', 'M4 11l8-7 8 7v9H4zM10 20v-6h4v6'],
  roadmap: ['ロードマップ', 'M5 19c9 0 0-7 7-7s0-7 7-7M5 19h.01M19 5h.01'],
  history: ['履歴', 'M12 4a8 8 0 1 0 .01 0M12 8v4l3 2'],
  check: ['チェック', 'M5 4h14v16H5zM8 12l3 3 5-6'],
  admin: ['管理', 'M9 5a3 3 0 1 0 .01 0M3 20c0-8 12-8 12 0M17 8v6M14 11h6'],
  profile: ['設定', 'M4 7h9M17 7h3M15 5v4M4 17h3M11 17h9M9 15v4'],
};
let me = S.user('u9');
const ui = { level: '', grade: 0, name: '', tab: 'people', q: '', csv: 'カテゴリ,段階,項目名,説明\nターン,2級以降,ブラケット,"エッジを変えずに、外側へ向きを変える。"\nジャンプ,2級以降,シングルループ,片足で踏み切り、同じ足で降りる。', checked: null };

const pages = () => ['home', 'roadmap', 'check', 'history', ...(me.role === 'admin' ? ['admin'] : []), 'profile'];
const page = () => { const h = location.hash.slice(1); return pages().includes(h) ? h : 'home'; };

const skillRow = (s, right) => `<li><button class="row" data-do="skill" data-id="${esc(s.id)}"><span class="t"><b>${esc(s.title)}</b><span class="sub">${esc(s.category)}・${esc(s.level)}</span></span>${right}</button></li>`;
const eventRow = (e, showTarget) => `<li class="log"><b>${e.skill ? esc(S.skill(e.skill)?.title) + '：' : ''}${esc(e.action)}</b>
  <p class="sub">${when(e.at)}　${esc(S.user(e.actor).name)}${showTarget && e.target && e.target !== e.actor ? ' → ' + esc(S.user(e.target).name) : ''}</p>${e.comment ? `<q>${esc(e.comment)}</q>` : ''}</li>`;
const newest = f => db.events.filter(f).sort((a, b) => b.at - a.at);
const queue = () => db.users.filter(u => S.canCheck(me, u))
  .flatMap(u => S.activeSkills().filter(s => S.statusOf(u.id, s.id) === 'pending').map(s => ({ u, s })));

const VIEWS = {
  login: () => `<div class="rink"><div class="in">${trace(100)}<h1>スケート部 練習帳</h1></div></div>
    <form class="wrap" data-form="login">
      <label class="field" for="no">学籍番号<input id="no" autocomplete="username" inputmode="text" value="0090009"></label>
      <label class="field" for="pw">パスワード<input id="pw" type="password" autocomplete="off" placeholder="試作では入力しないでください" disabled></label>
      <div class="btns"><button class="btn main">ログイン</button></div>
      <p class="sub" style="margin-top:16px">はじめての方、パスワードを忘れた方は、管理者から初期登録コードを受け取ってください。大学のパスワードは使いません。</p>
    </form>`,

  home() {
    const all = S.activeSkills(), aiming = me.kyu < KYU.indexOf('1級');
    const r = S.rate(me.id, aiming ? all.filter(s => s.level !== '2級以降') : all);
    const next = [...all.filter(s => S.statusOf(me.id, s.id) === 'doing'),
      ...all.filter(s => S.statusOf(me.id, s.id) === 'todo' && s.prereq.every(p => S.statusOf(me.id, p) === 'done'))].slice(0, 3);
    const wait = all.filter(s => S.statusOf(me.id, s.id) === 'pending');
    const notes = newest(e => e.target === me.id && e.comment).slice(0, 2);
    const q = queue();
    return `<div class="rink"><div class="in"><p class="who">${esc(me.name)}　${who(me)}</p>
      <h1 class="big num"><b>${r.pct ?? '未設定'}</b>${r.pct === null ? '' : '<small>% 達成</small>'}</h1>${trace(r.pct ?? 0)}
      ${bar(r.pct, aiming ? '1級までの達成率' : '全体の達成率')}<p style="margin-top:6px">${aiming ? '1級までの練習項目' : 'すべての練習項目'}　習得済み ${rateText(r)}</p></div></div>
    <div class="wrap">
      ${q.length ? `<section class="note"><h2>チェックの依頼が${q.length}件あります</h2><div class="btns"><a class="btn main" style="text-align:center;text-decoration:none" href="#check">依頼を見る</a></div></section>` : ''}
      <section><h2>次の練習</h2>${next.length ? `<ul class="rows">${next.map(s => skillRow(s, tag(S.statusOf(me.id, s.id)))).join('')}</ul>` : empty('次に進める項目はありません。')}</section>
      <section><h2>チェック待ち</h2>${wait.length ? `<ul class="rows">${wait.map(s => skillRow(s, tag('pending'))).join('')}</ul>` : empty('依頼中の項目はありません。')}</section>
      <section><h2>先輩からのコメント</h2>${notes.length ? `<ul class="rows">${notes.map(e => eventRow(e)).join('')}</ul>` : empty('コメントはまだありません。')}</section>
    </div>`;
  },

  roadmap: () => `<div class="wrap"><h1>ロードマップ</h1>
    <div class="chips" role="group" aria-label="段階で絞り込む">${['', ...LEVELS].map(l => `<button data-do="level" data-id="${l}" aria-pressed="${ui.level === l}">${l || 'すべて'}</button>`).join('')}</div>
    ${CATEGORIES.map(c => {
      const list = S.activeSkills().filter(s => s.category === c && (!ui.level || s.level === ui.level));
      if (!list.length) return '';
      const r = S.rate(me.id, list);
      return `<section class="cat"><header><h2 style="margin:0">${c}</h2><span class="sub num">${rateText(r)}</span>${bar(r.pct, c + 'の達成率')}</header>
        <ul class="rows">${list.map(s => skillRow(s, tag(S.statusOf(me.id, s.id)))).join('')}</ul></section>`;
    }).join('') || empty('この段階の項目はありません。')}</div>`,

  history() {
    const list = newest(e => e.target === me.id);
    return `<div class="wrap"><h1 style="margin-bottom:18px">履歴</h1>${list.length ? `<ul class="rows">${list.map(e => eventRow(e)).join('')}</ul>` : empty('記録はまだありません。')}</div>`;
  },

  check() {
    const q = queue();
    return `<div class="wrap"><h1>チェック</h1>
      <section style="margin-top:22px"><h2>あなたがチェックできる依頼 ${q.length}件</h2>
        <p class="sub">${me.grade === S.OBOG ? 'OB・OGは、全員のチェックができます。' : 'チェックできるのは、自分より学年も級も下の人です。'}</p>${q.length ? `<ul class="rows" style="margin-top:10px">${q.map(({ u, s }) =>
        `<li><button class="row" data-do="request" data-id="${esc(u.id)}" data-skill="${esc(s.id)}"><span class="t"><b>${esc(s.title)}</b><span class="sub">${esc(u.name)}　${who(u)}</span></span><span class="go">チェックする</span></button></li>`).join('')}</ul>` : empty('今はありません。')}</section>
      <section><h2>みんなの進み具合</h2><p class="sub">チェックの状況は、全員が見られます。</p>
        <div class="chips" role="group" aria-label="学年で絞り込む">${[0, ...S.GRADES].map(g => `<button data-do="grade" data-id="${g}" aria-pressed="${ui.grade === g}">${g ? S.gradeName(g) : '全員'}</button>`).join('')}</div>
        <label class="field" for="name">氏名で探す<input id="name" type="search" value="${esc(ui.name)}"></label><div id="everyone">${everyone()}</div></section></div>`;
  },

  admin() {
    const tabs = [['people', '部員'], ['skills', '練習項目'], ['csv', 'CSV取り込み'], ['log', '操作記録']];
    return `<div class="wrap"><h1>管理</h1><div class="chips" role="group" aria-label="管理メニュー">${tabs.map(([k, t]) => `<button data-do="tab" data-id="${k}" aria-pressed="${ui.tab === k}">${t}</button>`).join('')}</div>${ADMIN[ui.tab]()}</div>`;
  },

  profile: () => `<div class="wrap"><h1>設定</h1><dl class="kv"><dt>氏名</dt><dd>${esc(me.name)}</dd><dt>学籍番号</dt><dd class="num">${esc(me.studentNo)}</dd><dt>学年</dt><dd>${S.gradeName(me.grade)}</dd><dt>級</dt><dd>${KYU[me.kyu]}</dd><dt>役割</dt><dd>${ROLE[me.role]}</dd></dl>
    <p class="sub" style="margin-top:18px">氏名・学年・級の変更は管理者に依頼してください。</p>
    <div class="btns"><button class="btn" data-do="soon">パスワードを変更</button><button class="btn" data-do="logout">ログアウト</button></div>${API ? '<p style="margin-top:28px"><a href="verify.html" style="color:var(--blue);font-weight:700;display:inline-block;padding:10px 0">通信の検証ページを開く</a></p>' : ''}</div>`,
};

const ADMIN = {
  people: () => `<div class="btns" style="margin:0"><button class="btn main" data-do="newuser">部員を登録</button></div>
    <label class="field" for="q">氏名・学籍番号で探す<input id="q" type="search" value="${esc(ui.q)}"></label><div id="people">${people()}</div>`,
  skills: () => `<div class="btns" style="margin:0"><button class="btn main" data-do="editskill" data-id="">項目を追加</button></div>
    ${CATEGORIES.map(c => { const l = db.skills.filter(s => s.category === c); return `<section class="cat"><h2>${c}</h2><ul class="rows">${l.map((s, i) => `<li class="row"><span class="t ${s.active ? '' : 'off'}"><b>${esc(s.title)}</b><span class="sub">${esc(s.level)}${s.active ? '' : '・無効'}</span></span>
      <span class="edit"><button data-do="up" data-id="${esc(s.id)}" aria-label="${esc(s.title)}を上へ"${i ? '' : ' disabled'}>↑</button><button data-do="down" data-id="${esc(s.id)}" aria-label="${esc(s.title)}を下へ"${i < l.length - 1 ? '' : ' disabled'}>↓</button><button data-do="editskill" data-id="${esc(s.id)}" aria-label="${esc(s.title)}を編集">編集</button></span></li>`).join('')}</ul></section>`; }).join('')}`,
  csv: () => `<form data-form="csv"><label class="field" for="csv">CSVの内容（実際のデータは入れないでください）<textarea id="csv" rows="7">${esc(ui.csv)}</textarea></label>
    <p class="err" id="err" role="alert"></p><div class="btns"><button class="btn main">内容を確認</button></div></form>
    ${ui.checked ? `<section style="margin-top:24px"><h2>確認結果</h2><ul class="rows">${ui.checked.map(r => `<li class="row"><span class="t"><b>${esc(r.title || '（項目名なし）')}</b><span class="sub">${r.row}件目　${esc(r.category)}・${esc(r.level)}</span></span><b${r.error ? ' style="color:var(--red)"' : ''}>${esc(r.error || '問題なし')}</b></li>`).join('')}</ul>
      <div class="btns"><button class="btn main" data-do="import"${ui.checked.some(r => r.error) ? ' disabled' : ''}>${ui.checked.length}項目を取り込む</button></div></section>` : ''}`,
  log: () => `<ul class="rows">${newest(() => true).slice(0, 60).map(e => eventRow(e, true)).join('')}</ul><p class="sub" style="margin-top:12px">新しい順に60件まで表示しています。</p>`,
};
function people() {
  const q = ui.q.trim(), l = db.users.filter(u => !q || u.name.replace(/\s/g, '').includes(q.replace(/\s/g, '')) || u.studentNo.includes(q));
  return `<p class="sub" style="margin:14px 0 6px">${l.length}名</p>${l.length ? `<ul class="rows">${l.map(u => `<li><button class="row" data-do="edituser" data-id="${esc(u.id)}"><span class="t ${u.status === 'active' ? '' : 'off'}"><b>${esc(u.name)}</b><span class="sub num">${esc(u.studentNo)}　${who(u)}</span></span><b>${u.status === 'active' ? ROLE[u.role] : '停止中'}</b></button></li>`).join('')}</ul>` : empty('該当する部員はいません。')}`;
}

function everyone() {
  const q = ui.name.replace(/\s/g, ''), l = db.users.filter(u => u.status === 'active' && (!ui.grade || u.grade === ui.grade) && u.name.replace(/\s/g, '').includes(q));
  return `<p class="sub" style="margin:14px 0 6px">${l.length}名</p>${l.length ? `<ul class="rows">${l.map(u => {
    const r = S.rate(u.id);
    return `<li><button class="row" data-do="member" data-id="${esc(u.id)}"><span class="t"><b>${esc(u.name)}</b><span class="sub">${who(u)}　${rateText(r)}</span>${bar(r.pct, u.name + 'の達成率')}</span><b class="num">${r.pct ?? '–'}%</b></button></li>`;
  }).join('')}</ul>` : empty('該当する人はいません。')}`;
}
const checkedBy = (u, s) => { const e = newest(e => e.target === u.id && e.skill === s.id && e.action === 'チェック')[0]; return e && S.statusOf(u.id, s.id) === 'done' ? `<br>${when(e.at)} ${esc(S.user(e.actor).name)}がチェック` : ''; };
const checkerNames = t => { const all = S.checkersOf(t), now = all.filter(a => a.grade !== S.OBOG); return [now.slice(0, 5).map(a => esc(a.name)).join('、') + (now.length > 5 ? `ほか${now.length - 5}名` : ''), all.length > now.length ? 'OB・OG全員' : ''].filter(Boolean).join('、') || 'いません'; };

// 達成率を、氷に残る8の字の軌跡で表す
function trace(pct) {
  const d = 'M180 88C150 22 26 14 26 88S150 154 180 88S334 14 334 88S210 154 180 88';
  return `<svg viewBox="0 0 360 176" aria-hidden="true"><path class="trace all" d="${d}"/>${pct ? `<path class="trace now" pathLength="100" stroke-dasharray="${pct} 200" d="${d}"/>` : ''}</svg>`;
}

function render() {
  const p = me ? page() : 'login';
  $('view').innerHTML = VIEWS[p]();
  $('nav').innerHTML = me ? pages().map(k => `<a href="#${k}"${k === p ? ' aria-current="page"' : ''}>${svg(PAGES[k][1])}${PAGES[k][0]}</a>`).join('') : '';
}
let timer;
function toast(t) { $('toast').textContent = t; clearTimeout(timer); timer = setTimeout(() => $('toast').textContent = '', 3500); }
function sheet(title, body) {
  $('dlg').innerHTML = `<div class="top"><h2 id="dlg-title">${esc(title)}</h2><button data-do="close">閉じる</button></div>${body}`;
  if (!$('dlg').open) $('dlg').showModal();
}
const ERR = '<p class="err" id="err" role="alert"></p>';
function finish(text) { $('dlg').close(); render(); toast(text); }

function showCode(u, label) {
  const c = S.newCode(me, u.id, label);
  render();
  sheet('初期登録コード', `<p>${esc(u.name)}さんに、本人確認をしてから渡してください。</p><p class="code num">${c.code}</p>
    <div class="note"><p>${when(c.expires)}まで、1回だけ使えます。</p><p>この画面を閉じると、もう表示できません。</p></div><p class="sub" style="margin-top:12px">試作のため、このコードでは登録できません。</p>`);
}

const DO = {
  close: () => $('dlg').close(),
  soon: () => toast('フェーズ1で作成します。'),
  logout: () => switchTo(''),
  level: d => { ui.level = d.id; render(); },
  grade: d => { ui.grade = +d.id; render(); },
  tab: d => { ui.tab = d.id; render(); },
  up: d => { S.moveSkill(me, d.id, -1); render(); },
  down: d => { S.moveSkill(me, d.id, 1); render(); },
  skill(d) {
    const s = S.skill(d.id), st = S.statusOf(me.id, s.id), last = newest(e => e.target === me.id && e.skill === s.id && e.comment)[0];
    const act = { todo: ['start', '練習を始める'], doing: ['apply', 'チェックを依頼する'], pending: ['withdraw', '依頼を取り下げる'] }[st];
    sheet(s.title, `${tag(st)} <span class="sub">${esc(s.category)}・${esc(s.level)}</span><p style="margin-top:14px">${esc(s.description)}</p>
      <dl class="kv"><dt>前提項目</dt><dd>${s.prereq.map(p => `${esc(S.skill(p).title)}（${STATUS[S.statusOf(me.id, p)][0]}）`).join('<br>') || 'なし'}</dd><dt>関連資料</dt><dd>${s.material ? esc(s.material) + '（試作では開けません）' : 'なし'}</dd>${st === 'done' ? '' : `<dt>チェックできる人</dt><dd>${checkerNames(me)}</dd>`}</dl>
      ${last ? `<div class="note" style="margin-top:16px"><p>${esc(last.comment)}</p><p class="sub">${esc(S.user(last.actor).name)}　${when(last.at)}</p></div>` : ''}${ERR}
      ${act ? `<div class="btns"><button class="btn main" data-do="move" data-id="${esc(s.id)}" data-move="${act[0]}">${act[1]}</button></div>` : '<p class="sub" style="margin-top:16px">チェック済みの項目は、自分では変更できません。</p>'}`);
  },
  move(d) { S.memberMove(me, d.id, d.move); finish({ start: '練習中にしました。', apply: 'チェックを依頼しました。', withdraw: '依頼を取り下げました。' }[d.move]); },
  request(d) {
    const u = S.user(d.id), s = S.skill(d.skill);
    sheet(s.title, `<p><b>${esc(u.name)}</b>　${who(u)}</p><p style="margin-top:10px">${esc(s.description)}</p>
      <label class="field" for="comment">コメント（差戻しのときは必須）<textarea id="comment" rows="3" maxlength="300"></textarea></label>${ERR}
      <div class="btns"><button class="btn warn" data-do="ng" data-id="${esc(u.id)}" data-skill="${esc(s.id)}">差し戻す</button><button class="btn main" data-do="ok" data-id="${esc(u.id)}" data-skill="${esc(s.id)}">習得済みにする</button></div>`);
  },
  ok(d) { S.review(me, d.id, d.skill, true, $('comment').value); finish('習得済みにしました。'); },
  ng(d) { S.review(me, d.id, d.skill, false, $('comment').value); finish('差し戻しました。'); },
  member(d) {
    const u = S.user(d.id), r = S.rate(u.id);
    sheet(u.name, `<p class="sub">${who(u)}　習得済み ${rateText(r)}</p><div style="margin:10px 0 16px">${bar(r.pct, '達成率')}</div><ul class="rows">${S.activeSkills().map(s => `<li class="row"><span class="t"><b>${esc(s.title)}</b><span class="sub">${esc(s.category)}・${esc(s.level)}${checkedBy(u, s)}</span></span>${tag(S.statusOf(u.id, s.id))}</li>`).join('')}</ul>`);
  },
  newuser: () => sheet('部員を登録', `<form data-form="newuser"><label class="field" for="f-no">学籍番号（先頭の0も入力）<input id="f-no" autocomplete="off" required></label><label class="field" for="f-name">氏名<input id="f-name" autocomplete="off" required></label>
    <label class="field" for="f-grade">学年<select id="f-grade">${options(S.GRADES.map(g => [g, S.gradeName(g)]), 1)}</select></label><label class="field" for="f-kyu">持っている級<select id="f-kyu">${options(KYU.map((k, i) => [i, k]), 0)}</select></label>${ERR}<div class="btns"><button class="btn main">登録してコードを発行</button></div></form>`),
  edituser(d) {
    const u = S.user(d.id), self = u.id === me.id, on = u.status === 'active';
    sheet(u.name, `<p class="sub num">${esc(u.studentNo)}　${who(u)}　${on ? '利用中' : '停止中'}</p><form data-form="edituser" data-id="${esc(u.id)}">
      <label class="field" for="f-role">役割<select id="f-role"${self ? ' disabled' : ''}>${options(Object.entries(ROLE), u.role)}</select></label>
      <label class="field" for="f-kyu">持っている級<select id="f-kyu"${self ? ' disabled' : ''}>${options(KYU.map((k, i) => [i, k]), u.kyu)}</select></label>
      <label class="field" for="f-grade">学年<select id="f-grade"${self ? ' disabled' : ''}>${options(S.GRADES.map(g => [g, S.gradeName(g)]), u.grade)}</select></label>${ERR}
      <div class="btns"><button class="btn main">変更を保存</button></div></form>
      ${self ? '' : `<div class="btns">${on ? `<button class="btn" data-do="reset" data-id="${esc(u.id)}">パスワードを再設定</button><button class="btn warn" data-do="stop" data-id="${esc(u.id)}">利用を停止</button>` : `<button class="btn" data-do="resume" data-id="${esc(u.id)}">利用を再開</button>`}</div>`}`);
  },
  reset: d => showCode(S.user(d.id), 'パスワード再設定コードを発行'),
  stop: d => sheet(`${S.user(d.id).name}さんの利用を停止しますか？`, `<p>すぐにログインできなくなります。練習の記録は残り、あとで再開できます。</p>${ERR}<div class="btns"><button class="btn" data-do="edituser" data-id="${esc(d.id)}">戻る</button><button class="btn warn" data-do="stopyes" data-id="${esc(d.id)}">停止する</button></div>`),
  stopyes(d) { S.updateUser(me, d.id, { status: 'suspended' }); finish('利用を停止しました。'); },
  resume(d) { S.updateUser(me, d.id, { status: 'active' }); finish('利用を再開しました。'); },
  editskill(d) {
    const s = S.skill(d.id) || { category: CATEGORIES[0], level: LEVELS[0], title: '', description: '' };
    sheet(d.id ? '項目を編集' : '項目を追加', `<form data-form="skill" data-id="${esc(d.id)}"><label class="field" for="f-title">項目名<input id="f-title" value="${esc(s.title)}" maxlength="60" required></label>
      <label class="field" for="f-cat">カテゴリ<select id="f-cat">${options(CATEGORIES.map(c => [c, c]), s.category)}</select></label><label class="field" for="f-lev">段階<select id="f-lev">${options(LEVELS.map(c => [c, c]), s.level)}</select></label>
      <label class="field" for="f-desc">説明<textarea id="f-desc" rows="3" maxlength="300">${esc(s.description)}</textarea></label>${ERR}<div class="btns"><button class="btn main">保存</button></div></form>
      ${d.id ? `<div class="btns"><button class="btn ${s.active ? 'warn' : ''}" data-do="toggle" data-id="${esc(d.id)}">${s.active ? '無効にする' : '有効にする'}</button></div><p class="sub" style="margin-top:8px">無効にしても、これまでの記録は残ります。</p>` : ''}`);
  },
  toggle(d) { S.toggleSkill(me, d.id); finish('変更しました。'); },
  import() { const n = S.importCsv(me, ui.csv); ui.checked = null; ui.tab = 'skills'; finish(`${n}項目を取り込みました。`); },
};
const FORM = {
  login() { const u = db.users.find(x => x.studentNo === $('no').value.trim() && x.status === 'active'); if (u) switchTo(u.id); else toast('学籍番号またはパスワードが違います。'); },
  newuser() { showCode(S.addUser(me, { studentNo: $('f-no').value, name: $('f-name').value, grade: $('f-grade').value, kyu: $('f-kyu').value }), '初期登録コードを発行'); },
  edituser(d) { S.updateUser(me, d.id, { role: $('f-role').value, grade: $('f-grade').value, kyu: $('f-kyu').value }); finish('変更を保存しました。'); },
  skill(d) { S.saveSkill(me, d.id, { title: $('f-title').value, category: $('f-cat').value, level: $('f-lev').value, description: $('f-desc').value.trim() }); finish('保存しました。'); },
  csv() { ui.csv = $('csv').value; ui.checked = null; ui.checked = S.checkCsv(ui.csv); render(); },
};
function guard(fn) { try { fn(); } catch (e) { const m = $('dlg').open ? $('dlg').querySelector('#err') : $('err'); if (m) m.textContent = e.message; else toast(e.message); } }
function switchTo(id) {
  me = id ? S.user(id) : null;
  $('toast').textContent = '';
  $('as').value = [...$('as').options].some(o => o.value === id) ? id : '';
  if ($('dlg').open) $('dlg').close();
  render(); scrollTo(0, 0);
}

document.addEventListener('click', e => {
  if (e.target === $('dlg')) return $('dlg').close();
  const b = e.target.closest('[data-do]');
  if (b) guard(() => DO[b.dataset.do](b.dataset));
});
document.addEventListener('submit', e => { e.preventDefault(); guard(() => FORM[e.target.dataset.form](e.target.dataset)); });
document.addEventListener('input', e => {
  if (e.target.id === 'q') { ui.q = e.target.value; $('people').innerHTML = people(); }
  if (e.target.id === 'name') { ui.name = e.target.value; $('everyone').innerHTML = everyone(); }
  if (e.target.id === 'csv') ui.csv = e.target.value;
});
$('as').addEventListener('change', e => switchTo(e.target.value));
addEventListener('hashchange', () => { if ($('dlg').open) $('dlg').close(); render(); scrollTo(0, 0); $('view').focus({ preventScroll: true }); });
$('as').value = 'u9';
render();

// ホーム画面から独立して開くための準備。使えない環境では何もしない。
navigator.serviceWorker?.register('sw.js').catch(() => {});
