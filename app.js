import { KYU } from './data.js';
import * as S from './store.js';
import { API } from './config.js';
import * as L from './live.js';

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
const rateText = r => r.pct === null ? '未設定' : `${r.done}\u00a0/\u00a0${r.total}`;
const options = (list, cur) => list.map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(cur) ? ' selected' : ''}>${esc(t)}</option>`).join('');
const empty = t => `<p class="empty">${t}</p>`;

const ERR = '<p class="err" id="err" role="alert"></p>';
const newPassword = () => `<label class="field" for="pw">新しいパスワード（12文字以上）<input id="pw" type="password" autocomplete="new-password" minlength="12" maxlength="128" required></label>
      <label class="field" for="pw2">新しいパスワード（もう一度）<input id="pw2" type="password" autocomplete="new-password" maxlength="128" required></label>`;

const PAGES = {
  home: ['ホーム', 'M4 11l8-7 8 7v9H4zM10 20v-6h4v6'],
  roadmap: ['ロードマップ', 'M5 19c9 0 0-7 7-7s0-7 7-7M5 19h.01M19 5h.01'],
  history: ['履歴', 'M12 4a8 8 0 1 0 .01 0M12 8v4l3 2'],
  check: ['チェック', 'M5 4h14v16H5zM8 12l3 3 5-6'],
  admin: ['管理', 'M9 5a3 3 0 1 0 .01 0M3 20c0-8 12-8 12 0M17 8v6M14 11h6'],
  profile: ['設定', 'M4 7h9M17 7h3M15 5v4M4 17h3M11 17h9M9 15v4'],
};
let me = L.on ? null : S.user('u9');
let waiting = L.signedIn(), first = false, offline = false; // 読み込み中か、初回登録の画面か、通信できないか
const ui = { field: '', grade: 0, name: '', find: '', tab: 'people', q: '', open: {}, into: '', csv: L.on ? '' : 'STEP\t\t項目名\t\tチェックポイント\n1\t\tスピンの準備をしよう\n\t①\t両足スピン\t1\t軸を保てる\n\t\t\t2\t3回転できる\n\t②\t片足スピン\t3\t5回転できる', checked: null };

const pages = () => ['home', 'roadmap', 'check', 'history', ...(me.role === 'admin' ? ['admin'] : []), 'profile'];
const page = () => { const h = location.hash.slice(1); return pages().includes(h) ? h : 'home'; };

const skillRow = (s, right) => `<li><button class="row" data-do="skill" data-id="${esc(s.id)}"><span class="t"><b>${esc(s.title)}</b><span class="sub">${esc(s.field)} STEP ${s.step}　できた ${rateText(S.rate(me.id, [s]))}</span></span>${right}</button></li>`;
const eventRow = (e, showTarget) => `<li class="log"><b>${e.skill ? esc(S.skill(e.skill)?.title || '以前の項目') + '：' : ''}${esc(e.action)}</b>
  <p class="sub">${when(e.at)}　${esc(nameOf(e.actor))}${showTarget && e.target && e.target !== e.actor ? ' → ' + esc(nameOf(e.target)) : ''}</p>${e.comment ? `<q>${esc(e.comment)}</q>` : ''}</li>`;
const nameOf = id => S.user(id)?.name || '以前の部員';
const newest = f => db.events.filter(f).sort((a, b) => b.at - a.at);
const queue = () => db.users.filter(u => S.canCheck(me, u))
  .flatMap(u => S.activeSkills().filter(s => S.statusOf(u.id, s) === 'pending').map(s => ({ u, s, n: S.inState(u.id, s, 2).length })));

const VIEWS = {
  wait: () => `<div class="rink"><div class="in">${trace(100)}<h1>スケート部 練習帳</h1></div></div><div class="wrap"><p role="status">読み込んでいます。</p></div>`,

  offline: () => `<div class="wrap"><h1>通信できません</h1><p style="margin-top:12px">電波の届く場所で、もう一度読み込んでください。</p><div class="btns"><button class="btn main" data-do="again">もう一度読み込む</button></div></div>`,

  // 本物のログイン画面
  signin: () => `<div class="rink"><div class="in">${trace(100)}<h1>スケート部 練習帳</h1></div></div>
    <form class="wrap" data-form="${first ? 'redeem' : 'signin'}">${first ? '<h2>はじめての方・パスワードを忘れた方</h2>' : ''}
      <label class="field" for="no">学籍番号<input id="no" autocomplete="username" autocapitalize="off" spellcheck="false" maxlength="12" required></label>
      ${first ? `<label class="field" for="code">管理者から受け取ったコード<input id="code" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX" maxlength="14" required></label>
      ${newPassword()}` : '<label class="field" for="pw">パスワード<input id="pw" type="password" autocomplete="current-password" maxlength="128" required></label>'}
      ${ERR}<div class="btns"><button class="btn main">${first ? '登録してログイン' : 'ログイン'}</button></div>
      <div class="btns"><button type="button" class="btn" data-do="first">${first ? 'ログイン画面に戻る' : 'はじめての方・パスワードを忘れた方'}</button></div>
      <p class="sub" style="margin-top:16px">大学のパスワードは使わないでください。${first ? '' : '一度ログインすると、30日間はそのまま使えます。'}</p>
    </form>`,

  login: () => `<div class="rink"><div class="in">${trace(100)}<h1>スケート部 練習帳</h1></div></div>
    <form class="wrap" data-form="login">
      <label class="field" for="no">学籍番号<input id="no" autocomplete="username" inputmode="text" value="0090009"></label>
      <label class="field" for="pw">パスワード<input id="pw" type="password" autocomplete="off" placeholder="試作では入力しないでください" disabled></label>
      <div class="btns"><button class="btn main">ログイン</button></div>
      <p class="sub" style="margin-top:16px">はじめての方、パスワードを忘れた方は、管理者から初期登録コードを受け取ってください。大学のパスワードは使いません。</p>
    </form>`,

  home() {
    const goal = S.goalSkills(), aiming = me.kyu < KYU.indexOf('1級') && goal.length > 0, all = aiming ? goal : S.activeSkills();
    const r = S.rate(me.id, all);
    // 分野ごとに、まだ終わっていない一番低いSTEPから、次の技を2つまで選ぶ
    const next = S.fields().flatMap(f => {
      const left = all.filter(s => s.field === f && ['todo', 'doing'].includes(S.statusOf(me.id, s))), low = Math.min(...left.map(s => s.step));
      const l = left.filter(s => s.step === low), doing = s => S.statusOf(me.id, s) === 'doing';
      return [...l.filter(doing), ...l.filter(s => !doing(s))].slice(0, 2);
    });
    const wait = S.activeSkills().filter(s => S.statusOf(me.id, s) === 'pending');
    const notes = newest(e => e.target === me.id && e.comment).slice(0, 2);
    const q = queue();
    return `<div class="rink"><div class="in"><p class="who">${esc(me.name)}　${who(me)}</p>
      <h1 class="big num"><b>${r.pct ?? '未設定'}</b>${r.pct === null ? '' : '<small>% 達成</small>'}</h1>${trace(r.pct ?? 0)}
      ${bar(r.pct, aiming ? '1級までの達成率' : '全体の達成率')}<p style="margin-top:6px">${aiming ? '1級までのチェックポイント' : 'すべてのチェックポイント'}　できた ${rateText(r)}</p></div></div>
    <div class="wrap">
      ${q.length ? `<section class="note"><h2>チェックの依頼が${q.length}件あります</h2><div class="btns"><a class="btn main" style="text-align:center;text-decoration:none" href="#check">依頼を見る</a></div></section>` : ''}
      <section><h2>次の練習</h2>${next.length ? `<ul class="rows">${next.map(s => skillRow(s, tag(S.statusOf(me.id, s)))).join('')}</ul>` : empty('次に進める項目はありません。')}</section>
      <section><h2>チェック待ち</h2>${wait.length ? `<ul class="rows">${wait.map(s => skillRow(s, tag('pending'))).join('')}</ul>` : empty('依頼中の項目はありません。')}</section>
      <section><h2>先輩からのコメント</h2>${notes.length ? `<ul class="rows">${notes.map(e => eventRow(e)).join('')}</ul>` : empty('コメントはまだありません。')}</section>
    </div>`;
  },

  roadmap: () => `<div class="wrap"><h1>ロードマップ</h1>${fieldChips()}
    <label class="field" for="find">技を探す<input id="find" type="search" value="${esc(ui.find)}"></label><div id="skills">${roadmapList()}</div></div>`,

  history() {
    const list = newest(e => e.target === me.id);
    return `<div class="wrap"><h1 style="margin-bottom:18px">履歴</h1>${list.length ? `<ul class="rows">${list.map(e => eventRow(e)).join('')}</ul>` : empty('記録はまだありません。')}</div>`;
  },

  check() {
    const q = queue();
    return `<div class="wrap"><h1>チェック</h1>
      <section style="margin-top:22px"><h2>あなたがチェックできる依頼 ${q.length}件</h2>
        <p class="sub">${me.grade === S.OBOG ? 'OB・OGは、全員のチェックができます。' : 'チェックできるのは、自分より学年も級も下の人です。'}</p>${q.length ? `<ul class="rows" style="margin-top:10px">${q.map(({ u, s, n }) =>
        `<li><button class="row" data-do="request" data-id="${esc(u.id)}" data-skill="${esc(s.id)}"><span class="t"><b>${esc(s.title)}</b><span class="sub">${esc(u.name)}　${who(u)}　${n}ポイント</span></span><span class="go">チェックする</span></button></li>`).join('')}</ul>` : empty('今はありません。')}</section>
      <section><h2>みんなの進み具合</h2><p class="sub">チェックの状況は、全員が見られます。</p>
        <div class="chips" role="group" aria-label="学年で絞り込む">${[0, ...S.GRADES].map(g => `<button data-do="grade" data-id="${g}" aria-pressed="${ui.grade === g}">${g ? S.gradeName(g) : '全員'}</button>`).join('')}</div>
        <label class="field" for="name">氏名で探す<input id="name" type="search" value="${esc(ui.name)}"></label><div id="everyone">${everyone()}</div></section></div>`;
  },

  admin() {
    const tabs = [['people', '部員'], ['skills', '練習項目'], ['bulk', 'まとめて追加'], ['log', '操作記録']];
    return `<div class="wrap"><h1>管理</h1><div class="chips" role="group" aria-label="管理メニュー">${tabs.map(([k, t]) => `<button data-do="tab" data-id="${k}" aria-pressed="${ui.tab === k}">${t}</button>`).join('')}</div>${ADMIN[ui.tab]()}</div>`;
  },

  profile: () => `<div class="wrap"><h1>設定</h1><dl class="kv"><dt>氏名</dt><dd>${esc(me.name)}</dd><dt>学籍番号</dt><dd class="num">${esc(me.studentNo)}</dd><dt>学年</dt><dd>${S.gradeName(me.grade)}</dd><dt>級</dt><dd>${KYU[me.kyu]}</dd><dt>役割</dt><dd>${ROLE[me.role]}</dd></dl>
    <p class="sub" style="margin-top:18px">氏名・学年・級の変更は管理者に依頼してください。</p>
    <div class="btns"><button class="btn" data-do="${L.on ? 'changepw' : 'soon'}">パスワードを変更</button><button class="btn" data-do="logout">ログアウト</button></div>${API && !L.on ? '<p style="margin-top:28px"><a href="verify.html" style="color:var(--blue);font-weight:700;display:inline-block;padding:10px 0">通信の検証ページを開く</a></p>' : ''}</div>`,
};

const fieldNow = () => (S.fields().includes(ui.field) ? ui.field : S.fields()[0] || '');
const fieldChips = () => `<div class="chips" role="group" aria-label="分野を選ぶ">${S.fields().map(f => `<button data-do="field" data-id="${esc(f)}" aria-pressed="${fieldNow() === f}">${esc(f)}</button>`).join('')}</div>`;
const plain = v => v.replace(/\s/g, '');
const found = s => { const q = plain(ui.find); return !q || plain(s.title + s.points.map(p => p[1]).join('')).includes(q); };
// STEPごとに折りたたんで並べる。探しているときは、すべて開く。
function stepList(all, body, opened, extra = () => '') {
  const f = fieldNow();
  return S.stepsOf(f).map(n => {
    const list = all.filter(s => s.field === f && s.step === n), hit = list.filter(found), info = S.stepInfo(f, n), key = f + n;
    if (!hit.length) return '';
    const r = S.rate(me.id, list), open = ui.find ? true : ui.open[key] ?? opened(list);
    return `<details class="step" data-key="${esc(key)}"${open ? ' open' : ''}><summary><span class="h"><b>STEP ${n}</b><span class="sub num">${rateText(r)}</span></span>${info.note ? `<span class="sub">${esc(info.note)}</span>` : ''}${bar(r.pct, `STEP ${n}の達成率`)}</summary>${extra(f, n)}<ul class="rows">${hit.map(s => body(s, list)).join('')}</ul></details>`;
  }).join('') || empty(S.fields().length ? '該当する技はありません。' : '練習項目がまだありません。');
}
function roadmapList() {
  let first = true; // まだ終わっていない最初のSTEPだけを開いておく
  return stepList(S.activeSkills(), s => skillRow(s, tag(S.statusOf(me.id, s))), list => { const o = first && list.some(s => S.statusOf(me.id, s) !== 'done'); if (o) first = false; return o; });
}
const editList = () => stepList(db.skills, (s, l) => { const i = l.indexOf(s); return `<li class="row"><span class="t ${s.active ? '' : 'off'}"><b>${esc(s.title)}</b><span class="sub">チェックポイント ${s.points.length}個${s.active ? '' : '・無効'}</span></span>
      <span class="edit"><button data-do="up" data-id="${esc(s.id)}" aria-label="${esc(s.title)}を上へ"${i ? '' : ' disabled'}>↑</button><button data-do="down" data-id="${esc(s.id)}" aria-label="${esc(s.title)}を下へ"${i < l.length - 1 ? '' : ' disabled'}>↓</button><button data-do="editskill" data-id="${esc(s.id)}" aria-label="${esc(s.title)}を編集">編集</button></span></li>`; },
  () => false, (f, n) => `<div class="btns" style="margin:10px 0"><button class="btn" data-do="editstep" data-id="${esc(f)}" data-step="${n}">見出しを編集</button></div>`);
const checkedTable = c => `<section style="margin-top:24px"><h2>確認結果</h2><p>${esc(c.field)}：技 ${c.count}個、チェックポイント ${c.points}個</p>
      ${c.errors.length ? `<ul class="err" style="padding-left:1.2em;list-style:disc">${c.errors.slice(0, 20).map(e => `<li>${esc(e)}</li>`).join('')}</ul>` : ''}
      <div class="btns"><button class="btn main" data-do="import"${c.errors.length ? ' disabled' : ''}>${c.count}個の技を追加</button></div>
      ${c.steps.map(s => `<details class="step"><summary><span class="h"><b>STEP ${s.step}</b><span class="sub num">技 ${s.skills.length}個</span></span>${s.note ? `<span class="sub">${esc(s.note)}</span>` : ''}</summary><ul class="rows">${s.skills.map(k => `<li class="log"><b>${esc(k.title)}</b><p class="sub">${k.points.map(esc).join('<br>')}</p></li>`).join('')}</ul></details>`).join('')}</section>`;

const ADMIN = {
  people: () => `<div class="btns" style="margin:0"><button class="btn main" data-do="newuser">部員を登録</button></div>
    <label class="field" for="q">氏名・学籍番号で探す<input id="q" type="search" value="${esc(ui.q)}"></label><div id="people">${people()}</div>`,
  skills: () => `<div class="btns" style="margin:0"><button class="btn main" data-do="editskill" data-id="">技を追加</button></div>${fieldChips()}
    ${S.fields().length ? `<label class="field" for="f-goal">${esc(fieldNow())}で、1級までに必要な範囲<select id="f-goal">${options([[-1, '決めていない'], ...S.stepsOf(fieldNow()).map(n => [n, `STEP ${n}まで`])], Math.max(-1, ...S.stepsOf(fieldNow()).filter(n => S.stepInfo(fieldNow(), n).goal)))}</select></label>
    <label class="field" for="find">技を探す<input id="find" type="search" value="${esc(ui.find)}"></label>` : ''}<div id="skills">${editList()}</div>`,
  bulk: () => `<form data-form="bulk"><label class="field" for="into">分野<input id="into" list="fields" value="${esc(ui.into)}" maxlength="20" placeholder="例：スケーティング" required></label><datalist id="fields">${S.fields().map(f => `<option value="${esc(f)}">`).join('')}</datalist>
    <label class="field" for="csv">チェック表をコピーして貼り付け<textarea id="csv" rows="7">${esc(ui.csv)}</textarea></label><p class="sub" style="margin-top:8px">「STEP」「項目名」「チェックポイント」と書かれた見出しの行から、一番下まで選んでコピーします。部員の氏名は貼り付けないでください。</p>
    <p class="err" id="err" role="alert"></p><div class="btns"><button class="btn main">内容を確認</button></div></form>
    ${ui.checked ? checkedTable(ui.checked) : ''}`,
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
const MARK = [['まだ', 'todo'], ['練習中', 'doing'], ['チェック待ち', 'pending'], ['できた', 'done']];
const byText = (uid, pid) => { const e = db.checks[uid]?.[pid]; return e && S.pointState(uid, pid) === 3 ? `${when(e.at)} ${esc(nameOf(e.actor))}がチェック` : ''; };
// チェックポイントの一覧。pick に入る状態のものは、選べる形で出す。
const pointList = (uid, s, pick = [], label = '', on = false) => `<ul class="pts">${s.points.map(([pid, text]) => {
  const st = S.pointState(uid, pid);
  return pick.includes(st) ? `<li><label><input type="checkbox" name="pt" value="${esc(pid)}"${on ? ' checked' : ''}><span>${esc(text)}${label ? `<span class="sub">${label}</span>` : ''}</span></label></li>`
    : `<li><i class="mark ${MARK[st][1]}">${svg(STATUS[MARK[st][1]][1])}</i><span>${esc(text)}<span class="sub">${MARK[st][0]}　<span data-by="${esc(uid)} ${esc(pid)}">${byText(uid, pid)}</span></span></span></li>`;
}).join('')}</ul>`;
// だれがチェックしたかは、一覧を出したあとで読み込んで書き足す
function fillBy(uid) {
  if (L.on) L.member(uid).then(() => $('dlg').querySelectorAll('[data-by]').forEach(el => { const [u, p] = el.dataset.by.split(' '); el.innerHTML = byText(u, p); })).catch(e => { if (e.code === 'auth') signOut(e.message); });
}
const ticked = on => [...$('dlg').querySelectorAll('[name=pt]')].filter(x => x.checked === on).map(x => x.value);
const checkerNames = t => { const all = S.checkersOf(t), now = all.filter(a => a.grade !== S.OBOG); return [now.slice(0, 5).map(a => esc(a.name)).join('、') + (now.length > 5 ? `ほか${now.length - 5}名` : ''), all.length > now.length ? 'OB・OG全員' : ''].filter(Boolean).join('、') || 'いません'; };

// 達成率を、氷に残る8の字の軌跡で表す
function trace(pct) {
  const d = 'M180 88C150 22 26 14 26 88S150 154 180 88S334 14 334 88S210 154 180 88';
  return `<svg viewBox="0 0 360 176" aria-hidden="true"><path class="trace all" d="${d}"/>${pct ? `<path class="trace now" pathLength="100" stroke-dasharray="${pct} 200" d="${d}"/>` : ''}</svg>`;
}

function render() {
  const p = waiting ? 'wait' : offline ? 'offline' : me ? page() : L.on ? 'signin' : 'login';
  $('view').innerHTML = VIEWS[p]();
  $('nav').innerHTML = me && !waiting && !offline ? pages().map(k => `<a href="#${k}"${k === p ? ' aria-current="page"' : ''}>${svg(PAGES[k][1])}${PAGES[k][0]}</a>`).join('') : '';
}
let timer;
function toast(t, ms = 3500) { $('toast').textContent = t; clearTimeout(timer); timer = setTimeout(() => $('toast').textContent = '', ms); }
function sheet(title, body) {
  $('dlg').innerHTML = `<div class="top"><h2 id="dlg-title">${esc(title)}</h2><button data-do="close">閉じる</button></div>${body}`;
  if (!$('dlg').open) $('dlg').showModal();
}
function finish(text) { $('dlg').close(); render(); toast(text); }

function showCode(u, label) {
  const c = S.newCode(me, u.id, label);
  render();
  codeSheet(u.name, c);
}
function codeSheet(name, c) {
  sheet('初期登録コード', `<p>${esc(name)}さんに、本人確認をしてから渡してください。</p><p class="code num">${c.code}</p>
    <div class="note"><p>${when(c.expires)}まで、1回だけ使えます。</p><p>この画面を閉じると、もう表示できません。</p></div>${L.on ? '' : '<p class="sub" style="margin-top:12px">試作のため、このコードでは登録できません。</p>'}`);
}

// 先に画面を変え、裏で保存する。保存できなかったら、最新の内容を読み直して知らせる。
// 順番が入れ替わらないように1つずつ送り、失敗したら、後に続く分は送らずにやめる。
let saving = 0, edits = 0, sending = Promise.resolve(), round = 0;
function save(action, data) {
  if (!L.on) return;
  saving++; edits++;
  const mine = round;
  sending = sending.then(() => (mine === round ? L.call(action, data) : null)).catch(e => { round++; return recover(e); }).finally(() => { saving--; });
}
async function recover(e) {
  if (e.code === 'auth') return signOut(e.message);
  try { me = await L.load(); } catch (again) { if (again.code === 'auth') return signOut(again.message); offline = true; }
  if ($('dlg').open) $('dlg').close();
  render();
  toast(e.code === 'network' ? '通信が切れました。保存できたか、画面で確かめてください。' : '保存できませんでした。' + e.message, 8000);
}
function signOut(text) { round++; me = null; waiting = false; first = false; if ($('dlg').open) $('dlg').close(); render(); if (text) toast(text, 8000); }

// 返事を待つ操作。待つ間はボタンを押せなくする。
let busy = false;
async function waitFor(fn) {
  if (busy) return;
  busy = true;
  const buttons = [...document.querySelectorAll('main button, dialog button')].filter(b => !b.disabled);
  buttons.forEach(b => { b.disabled = true; });
  toast('通信しています。', 60000);
  try { await sending; await fn(); if ($('toast').textContent === '通信しています。') toast('', 0); } catch (e) {
    toast('', 0);
    if (e.code === 'auth') signOut(e.message); else guard(() => { throw e; });
  } finally { busy = false; buttons.forEach(b => { b.disabled = false; }); }
}
async function refresh() {
  const at = edits;
  try { const u = await L.load(() => at === edits); if (!u) return; me = u; if (!$('dlg').open && !document.activeElement?.matches('input,textarea,select')) render(); } catch (e) { if (e.code === 'auth') signOut(e.message); }
}

const DO = {
  again: () => location.reload(),
  first: () => { first = !first; render(); },
  changepw: () => sheet('パスワードを変更', `<form data-form="changepw"><label class="field" for="old">今のパスワード<input id="old" type="password" autocomplete="current-password" maxlength="128" required></label>${newPassword()}${ERR}<div class="btns"><button class="btn main">変更する</button></div></form><p class="sub" style="margin-top:12px">ほかの端末では、ログインし直しが必要になります。</p>`),
  close: () => $('dlg').close(),
  soon: () => toast('フェーズ1で作成します。'),
  logout: () => { if (!L.on) return switchTo(''); L.logout(); signOut('ログアウトしました。'); },
  field: d => { ui.field = d.id; render(); },
  grade: d => { ui.grade = +d.id; render(); },
  tab: d => { ui.tab = d.id; render(); },
  up: d => { S.moveSkill(me, d.id, -1); save('moveSkill', { id: d.id, dir: -1 }); render(); },
  down: d => { S.moveSkill(me, d.id, 1); save('moveSkill', { id: d.id, dir: 1 }); render(); },
  skill(d) {
    const s = S.skill(d.id), st = S.statusOf(me.id, s), last = newest(e => e.target === me.id && e.skill === s.id && e.comment)[0];
    const open = S.inState(me.id, s, 0, 1).length, wait = S.inState(me.id, s, 2).length;
    sheet(s.title, `${tag(st)} <span class="sub">${esc(s.field)} STEP ${s.step}</span>
      ${last ? `<div class="note" style="margin-top:14px"><p>${esc(last.comment)}</p><p class="sub">${esc(nameOf(last.actor))}　${when(last.at)}</p></div>` : ''}
      <form data-form="request" data-id="${esc(s.id)}">${pointList(me.id, s, [0, 1], '', true)}${ERR}
      ${open ? '<p class="sub" style="margin-top:12px">できるようになったポイントだけを選んで、依頼してください。</p><div class="btns"><button class="btn main">チェックを依頼する</button></div>' : ''}</form>
      ${wait ? `<div class="btns"><button class="btn" data-do="withdraw" data-id="${esc(s.id)}">依頼を取り下げる</button></div>` : ''}
      <p class="sub" style="margin-top:16px">チェックできる人：${checkerNames(me)}</p>`);
    fillBy(me.id);
  },
  withdraw(d) { S.withdraw(me, d.id); save('withdraw', { skill: d.id }); finish('依頼を取り下げました。'); },
  request(d) {
    const u = S.user(d.id), s = S.skill(d.skill);
    sheet(s.title, `<p><b>${esc(u.name)}</b>　${who(u)}　<span class="sub">${esc(s.field)} STEP ${s.step}</span></p>
      <form data-form="review" data-id="${esc(u.id)}" data-skill="${esc(s.id)}"><p class="sub" style="margin-top:12px">できていたポイントに印を付けます。印のないものは差し戻します。</p>
      ${pointList(u.id, s, [2], 'チェック待ち')}<div class="btns"><button type="button" class="btn" data-do="allok">すべてできた</button></div>
      <label class="field" for="comment">コメント（できていないポイントがあるときは必須）<textarea id="comment" rows="3" maxlength="300"></textarea></label>${ERR}
      <div class="btns"><button class="btn main">結果を保存</button></div></form>`);
    fillBy(u.id);
  },
  allok: () => $('dlg').querySelectorAll('[name=pt]').forEach(x => { x.checked = true; }),
  member(d) {
    const u = S.user(d.id), r = S.rate(u.id);
    sheet(u.name, `<p class="sub">${who(u)}　できたポイント ${rateText(r)}</p><div style="margin:10px 0 16px">${bar(r.pct, '達成率')}</div>
      ${S.fields().map(f => `<h3 style="margin-top:18px">${esc(f)}</h3>${S.stepsOf(f).map(n => { const l = S.activeSkills().filter(s => s.field === f && s.step === n); return l.length ? `<details class="step"><summary><span class="h"><b>STEP ${n}</b><span class="sub num">${rateText(S.rate(u.id, l))}</span></span></summary>
        ${l.map(s => `<details class="in"><summary><span class="t">${esc(s.title)}</span>${tag(S.statusOf(u.id, s))}</summary>${pointList(u.id, s)}</details>`).join('')}</details>` : ''; }).join('')}`).join('')}
      <p class="sub" style="margin-top:16px">チェックできる人：${checkerNames(u)}</p>`);
    fillBy(u.id);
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
  reset: d => (L.on ? waitFor(async () => { const c = await L.call('issue', { id: d.id }); codeSheet(S.user(d.id).name, { code: c.code, expires: c.exp }); }) : showCode(S.user(d.id), 'パスワード再設定コードを発行')),
  stop: d => sheet(`${S.user(d.id).name}さんの利用を停止しますか？`, `<p>すぐにログインできなくなります。練習の記録は残り、あとで再開できます。</p>${ERR}<div class="btns"><button class="btn" data-do="edituser" data-id="${esc(d.id)}">戻る</button><button class="btn warn" data-do="stopyes" data-id="${esc(d.id)}">停止する</button></div>`),
  stopyes(d) { if (L.on) return change(d.id, { status: 'suspended' }, '利用を停止しました。'); S.updateUser(me, d.id, { status: 'suspended' }); finish('利用を停止しました。'); },
  resume(d) { if (L.on) return change(d.id, { status: 'active' }, '利用を再開しました。'); S.updateUser(me, d.id, { status: 'active' }); finish('利用を再開しました。'); },
  editskill(d) {
    const s = S.skill(d.id) || { field: fieldNow(), step: 1, title: '', points: [] };
    sheet(d.id ? '技を編集' : '技を追加', `<form data-form="skill" data-id="${esc(d.id)}"><label class="field" for="f-title">技の名前<input id="f-title" value="${esc(s.title)}" maxlength="100" required></label>
      <label class="field" for="f-field">分野（新しい名前も入力できます）<input id="f-field" list="fields2" value="${esc(s.field)}" maxlength="20" required></label><datalist id="fields2">${S.fields().map(f => `<option value="${esc(f)}">`).join('')}</datalist>
      <label class="field" for="f-step">STEP<input id="f-step" type="number" min="0" max="99" value="${s.step}" required></label>
      <label class="field" for="f-pts">チェックポイント（1行に1つ）<textarea id="f-pts" rows="7" required>${esc(s.points.map(p => p[1]).join('\n'))}</textarea></label>
      ${d.id ? '<p class="sub" style="margin-top:8px">文を直しても、部員の記録は引き継がれます。行を消すと、そのポイントの記録は表示されなくなります。まったく別の内容にするときは、古い行を消して保存してから、新しい行を足してください。</p>' : ''}${ERR}<div class="btns"><button class="btn main">保存</button></div></form>
      ${d.id ? `<div class="btns"><button class="btn ${s.active ? 'warn' : ''}" data-do="toggle" data-id="${esc(d.id)}">${s.active ? '無効にする' : '有効にする'}</button></div><p class="sub" style="margin-top:8px">無効にしても、これまでの記録は残ります。</p>` : ''}`);
  },
  editstep: d => sheet(`${d.id} STEP ${d.step}`, `<form data-form="step" data-id="${esc(d.id)}" data-step="${esc(d.step)}"><label class="field" for="f-note">見出し（空欄でもよい）<input id="f-note" value="${esc(S.stepInfo(d.id, +d.step).note)}" maxlength="200"></label>${ERR}<div class="btns"><button class="btn main">保存</button></div></form>`),
  toggle(d) {
    if (L.on) return editSkills('setSkill', { id: d.id, active: !S.skill(d.id).active }, '変更しました。');
    S.toggleSkill(me, d.id); finish('変更しました。'); },
  import() {
    const c = ui.checked, done = () => { ui.checked = null; ui.csv = ''; ui.into = ''; ui.field = c.field; ui.tab = 'skills'; }, text = `${c.count}個の技を追加しました。`;
    if (L.on) return editSkills('importSkills', { field: c.field, steps: c.steps.map(s => [s.step, s.note, s.skills.map(k => [k.title, k.points])]) }, text, done);
    S.importTable(me, c); done(); finish(text);
  },
};
// 部員の登録内容の変更は、確実に保存できてから画面を変える
const change = (id, v, text) => waitFor(async () => { await L.call('updateUser', { id, ...v }); me = await L.load(); finish(text); });
const editSkills = (action, v, text, after = () => {}) => waitFor(async () => { me = await L.apply(action, v); after(); finish(text); });
const twice = () => { if ($('pw').value !== $('pw2').value) throw new Error('新しいパスワードが2つで違います。'); return $('pw').value; };
const FORM = {
  signin() { const no = $('no').value, pw = $('pw').value; waitFor(async () => { me = await L.login(no, pw); location.hash = ''; render(); scrollTo(0, 0); }); },
  redeem() { const no = $('no').value, code = $('code').value, pw = twice(); waitFor(async () => { me = await L.redeem(no, code, pw); first = false; location.hash = ''; render(); scrollTo(0, 0); }); },
  changepw() { const old = $('old').value, pw = twice(); waitFor(async () => { await L.password(old, pw); finish('パスワードを変更しました。'); }); },
  login() { const u = db.users.find(x => x.studentNo === $('no').value.trim() && x.status === 'active'); if (u) switchTo(u.id); else toast('学籍番号またはパスワードが違います。'); },
  newuser() {
    if (L.on) { const v = { no: $('f-no').value, name: $('f-name').value, grade: L.gradeOut($('f-grade').value), kyu: +$('f-kyu').value }; return waitFor(async () => { const c = await L.call('addUser', v); codeSheet(v.name, { code: c.code, expires: c.exp }); me = await L.load(); render(); }); }
    showCode(S.addUser(me, { studentNo: $('f-no').value, name: $('f-name').value, grade: $('f-grade').value, kyu: $('f-kyu').value }), '初期登録コードを発行');
  },
  edituser(d) {
    if (L.on) return change(d.id, { role: $('f-role').value, grade: L.gradeOut($('f-grade').value), kyu: +$('f-kyu').value }, '変更を保存しました。');
    S.updateUser(me, d.id, { role: $('f-role').value, grade: $('f-grade').value, kyu: $('f-kyu').value }); finish('変更を保存しました。');
  },
  request(d) { const points = ticked(true); S.request(me, d.id, points); save('request', { skill: d.id, points }); finish('チェックを依頼しました。'); },
  review(d) {
    const pass = ticked(true), back = ticked(false), comment = $('comment').value;
    S.review(me, d.id, d.skill, pass, back, comment); save('check', { id: d.id, skill: d.skill, pass, back, comment });
    finish(back.length ? (pass.length ? `${pass.length}件をチェックし、${back.length}件を差し戻しました。` : '差し戻しました。') : 'チェックしました。');
  },
  skill(d) {
    const texts = $('f-pts').value.split('\n').map(x => x.trim()).filter(Boolean);
    const v = { field: $('f-field').value.trim(), step: +$('f-step').value, title: $('f-title').value.trim(), points: S.matchPoints(S.skill(d.id)?.points || [], texts) };
    if (L.on) return editSkills('saveSkill', { ...v, ...(d.id ? { id: d.id } : {}) }, '保存しました。');
    S.saveSkill(me, d.id, v); finish('保存しました。');
  },
  step(d) { const note = $('f-note').value; if (L.on) return editSkills('setStep', { field: d.id, step: +d.step, note }, '保存しました。'); S.setStep(me, d.id, +d.step, note); finish('保存しました。'); },
  bulk() { ui.csv = $('csv').value; ui.into = $('into').value; ui.checked = null; ui.checked = S.readTable(ui.into, ui.csv); render(); },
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
  if (e.target.id === 'find') { ui.find = e.target.value; $('skills').innerHTML = page() === 'admin' ? editList() : roadmapList(); }
  if (e.target.id === 'csv') ui.csv = e.target.value;
  if (e.target.id === 'into') ui.into = e.target.value;
});
document.addEventListener('change', e => {
  if (e.target.id !== 'f-goal') return;
  const field = fieldNow(), step = +e.target.value, text = '1級までに必要な範囲を保存しました。';
  guard(() => { if (L.on) editSkills('setGoal', { field, step }, text); else { S.setGoal(me, field, step); finish(text); } });
});
// 開いたSTEPを覚えておき、画面を作り直しても閉じないようにする
document.addEventListener('toggle', e => { const k = e.target.dataset?.key; if (k && !ui.find) ui.open[k] = e.target.open; }, true);
$('as')?.addEventListener('change', e => switchTo(e.target.value));
addEventListener('hashchange', () => { if ($('dlg').open) $('dlg').close(); render(); scrollTo(0, 0); $('view').focus({ preventScroll: true }); });
if (!L.on) $('as').value = 'u9';
render();
if (waiting) {
  L.load().then(u => { me = u; }, e => { if (e.code !== 'auth') offline = true; toast(e.message, 8000); }).finally(() => { waiting = false; render(); });
}
// しばらくぶりに開いたら、最新の内容に更新する
let left = Date.now();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { left = Date.now(); return; }
  if (L.on && me && !saving && !busy && Date.now() - left > 60000) refresh();
});
addEventListener('beforeunload', e => { if (saving) e.preventDefault(); });

// ホーム画面から独立して開くための準備。使えない環境では何もしない。
navigator.serviceWorker?.register('sw.js').catch(() => {});
