// 検証1 段階B：公開ページからApps Scriptを呼び、安全に動くかを自動で確かめる。
// パスワード・コード・ログイン証明は、この画面のメモリ上だけに置き、結果にも出さない。
import { API } from './config.js';

const $ = id => document.getElementById(id);
const secrets = [], rows = [];
const rand = () => { const s = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, ''); return s; };
const secret = () => { const s = rand(); secrets.push(s); return s; };
const mid = a => [...a].sort((x, y) => x - y)[a.length >> 1];
const sec = ms => (ms / 1000).toFixed(1) + '秒';

async function raw(body, url = API) {
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), 60000);
  try {
    // 本文だけで送る。URLには何も付けない。
    const r = await fetch(url, { method: 'POST', body, credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', signal: stop.signal });
    return await r.json();
  } finally { clearTimeout(t); }
}
const call = (action, data = {}) => raw(JSON.stringify({ action, ...data }));
const timed = async f => { const t = performance.now(), r = await f(); return { r, ms: performance.now() - t }; };

function show(no, what, result, memo) {
  rows.push([no, what, result, memo]);
  const li = document.createElement('li'), t = document.createElement('span'), b = document.createElement('b'), m = document.createElement('span'), s = document.createElement('b');
  li.className = 'row'; t.className = 't'; m.className = 'sub';
  b.textContent = what; m.textContent = memo; s.textContent = result;
  if (result === '不合格') s.style.color = 'var(--red)';
  t.append(b, m); li.append(t, s); $('rows').append(li);
  $('result').hidden = false;
  $('text').value = ['番号\t確かめたこと\t結果\t実測・メモ', ...rows.map(r => r.join('\t'))].join('\n');
}
async function step(no, what, fn) {
  $('state').textContent = `確認中：${what}`;
  try {
    const { ng, memo } = await fn();
    show(no, what, ng.length ? '不合格' : '合格', (ng.length ? '違った点：' + ng.join('、') + '。' : '') + memo);
    return !ng.length;
  } catch (e) {
    show(no, what, '不合格', e.name === 'AbortError' ? '60秒たっても返事がない' : '通信できない：' + e.message);
    return false;
  }
}
const need = (pairs, memo) => ({ ng: pairs.filter(p => !p[1]).map(p => p[0]), memo: memo ?? `${pairs.length}点を確認` });

const ADMIN = '0090101', no = i => '00902' + String(i).padStart(2, '0');
const WAIT = /試行回数/, BAD = /学籍番号またはパスワード/;

async function run(start) {
  const st = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  show('–', '使った端末', '情報', `${/iPhone|iPad/.test(navigator.userAgent) ? 'iPhone・iPad' : /Android/.test(navigator.userAgent) ? 'Android' : 'パソコン'}、${st ? '独立したアプリの画面' : 'ブラウザーの画面'}`);

  if (!await step(11, '送信と受け取り', async () => {
    const t = []; let ok = true;
    for (let i = 0; i < 5; i++) { const x = await timed(() => call('ping')); ok &&= x.r.ok; t.push(x.ms); }
    return need([['返事が正しい', ok]], `5回：中央値${sec(mid(t))}、最大${sec(Math.max(...t))}`);
  })) return;

  await step(8, 'ログインしていない人を拒否', async () => {
    const list = [];
    for (const token of [undefined, 'x', rand() + '=']) for (const a of ['me', 'people', 'issue', 'status']) list.push([a, token]);
    const got = await Promise.all(list.map(([a, token]) => call(a, { token, id: 'x', status: 'active' })));
    return need(got.map((r, i) => [list[i][0], r.ok === false && Object.keys(r).length === 2]));
  });
  await step(6, '用意していない呼び出しを拒否', async () => {
    const list = ['', '{', 'null', '{}', ...['login_', 'users_', '__proto__', 'constructor', '検証を準備', '検証を片付け'].map(action => JSON.stringify({ action })), JSON.stringify({ action: 'ping', x: 'x'.repeat(3000) })];
    const got = await Promise.all(list.map(b => raw(b)));
    return need(got.map((r, i) => [list[i].slice(0, 30) || '空の送信', r.ok === false && !/Error|_/.test(r.error)]));
  });

  const pw = secret(); let admin;
  if (!await step(3, '管理者の初回登録とログイン', async () => {
    secrets.push(start);
    const wrong = await call('redeem', { no: ADMIN, code: 'AAAA-BBBB-CCCC', pw, mix: rand() });
    const r = await call('redeem', { no: ADMIN, code: start, pw, mix: rand() });
    const again = await call('redeem', { no: ADMIN, code: start, pw, mix: rand() });
    const l = await timed(() => call('login', { no: ADMIN, pw }));
    admin = l.r.token; secrets.push(admin);
    return need([['違うコードを拒否', !wrong.ok], ['開始コードで登録', r.ok], ['乱数を混ぜた', r.mixed], ['使い回しを拒否', !again.ok], ['ログイン', l.r.ok]], `ログイン${sec(l.ms)}`);
  })) { show('–', 'ここで中断', '情報', '開始コードが違うか、使用済みです。「検証を準備」をもう一度実行してください'); return; }

  const people = (await call('people', { token: admin })).people, id = i => people.find(p => p.no === no(i)).id;
  const team = [1, 2, 3, 4, 5, 6, 7, 8], pass = {}, token = {};

  await step(3, '8人が同時に初回登録', async () => {
    const codes = await Promise.all(team.map(i => call('issue', { token: admin, id: id(i) })));
    codes.forEach(c => c.code && secrets.push(c.code)); team.forEach(i => { pass[i] = secret(); });
    const got = await Promise.all(team.map((i, k) => call('redeem', { no: no(i), code: codes[k].code, pw: pass[i] })));
    return need(team.map((i, k) => [`部員${i}`, codes[k].ok && got[k].ok]), '8人全員');
  });
  await step(10, '8人が同時にログイン', async () => {
    const got = await Promise.all(team.map(i => timed(() => call('login', { no: no(i), pw: pass[i] }))));
    got.forEach((x, k) => { token[team[k]] = x.r.token; if (x.r.token) secrets.push(x.r.token); });
    const t = got.map(x => x.ms);
    const me = await Promise.all(team.map(i => call('me', { token: token[i] })));
    return need([...got.map((x, k) => [`部員${team[k]}`, x.r.ok]), ...me.map((m, k) => [`部員${team[k]}の本人確認`, m.name === '試験 部員' + team[k]])], `中央値${sec(mid(t))}、最大${sec(Math.max(...t))}`);
  });
  await step(4, '部員は管理者の操作ができない', async () => {
    const list = await call('people', { token: token[1] });
    return need([['コード発行を拒否', !(await call('issue', { token: token[1], id: id(2) })).ok], ['停止を拒否', !(await call('status', { token: token[1], id: id(2), status: 'suspended' })).ok],
      ['一覧は見られる', list.ok], ['学籍番号は含まれない', !JSON.stringify(list).includes('00902')]]);
  });
  await step(4, '停止・再開・ログアウト・再設定がすぐ効く', async () => {
    const before = await call('me', { token: token[1] });
    await call('status', { token: admin, id: id(1), status: 'suspended' });
    const a = await call('me', { token: token[1] }), b = await call('login', { no: no(1), pw: pass[1] });
    await call('status', { token: admin, id: id(1), status: 'active' });
    const c = await call('me', { token: token[1] });
    await call('logout', { token: token[2] });
    const d = await call('me', { token: token[2] });
    const n = await call('issue', { token: admin, id: id(3) }); secrets.push(n.code);
    const e = await call('me', { token: token[3] }), f = await call('login', { no: no(3), pw: pass[3] });
    return need([['停止前は使える', before.ok], ['停止がすぐ効く', !a.ok], ['停止中はログイン不可', !b.ok], ['再開しても古いログインは無効', !c.ok], ['ログアウト', !d.ok], ['再設定で古いログインが無効', n.ok && !e.ok], ['古いパスワードを拒否', !f.ok]]);
  });
  await step(5, '同じコードを5か所で同時に使う', async () => {
    const c = await call('issue', { token: admin, id: id(9) }); secrets.push(c.code);
    const got = await Promise.all([1, 2, 3, 4, 5].map(() => call('redeem', { no: no(9), code: c.code, pw: secret() })));
    const n = got.filter(r => r.ok).length;
    return need([['成立は1回だけ', n === 1]], `成立${n}回`);
  });
  await step(5, '10か所から同時に間違える', async () => {
    const got = await Promise.all(Array.from({ length: 10 }, () => call('login', { no: no(10), pw: rand() })));
    const tried = got.filter(r => BAD.test(r.error)).length, stopped = got.filter(r => WAIT.test(r.error)).length;
    return need([['試せたのは5回だけ', tried === 5], ['残りは停止', stopped === 5]], `試せた${tried}回、止めた${stopped}回`);
  });
  await step(5, '応答時間から登録の有無が分かりにくい', async () => {
    // 登録済み（設定済み2人）と未登録の番号を、交互に5回ずつ×2組
    const a = [], b = [];
    for (const [x, y] of [[no(4), '0099801'], [no(5), '0099802']]) for (let i = 0; i < 5; i++) {
      const order = i % 2 ? [[y, b], [x, a]] : [[x, a], [y, b]];
      for (const [n, to] of order) { const r = await timed(() => call('login', { no: n, pw: rand() })); if (!BAD.test(r.r.error)) throw new Error('想定と違う返事'); to.push(r.ms); }
    }
    const p = mid(a), q = mid(b), spread = Math.max(...a, ...b) - Math.min(...a, ...b);
    return need([['差が小さい', Math.abs(p - q) <= Math.max(300, Math.min(p, q) * 0.2)]], `登録あり${sec(p)}、なし${sec(q)}（各10回の中央値）。ばらつき${sec(spread)}`);
  });
  await step(9, '秘密がURLや端末に残っていない', async () => {
    let kept = location.href + document.cookie + performance.getEntriesByType('resource').map(e => e.name).join();
    try { kept += JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }); } catch { /* 使えない端末では何も残らない */ }
    let cached = 0;
    if (self.caches) for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) if (/script\.google/.test(r.url)) cached++;
    return need([['URLや保存場所にない', !secrets.filter(Boolean).some(s => kept.includes(s) || kept.includes(encodeURIComponent(s)))], ['通信の内容を保存していない', cached === 0]], `${secrets.filter(Boolean).length}個を探した`);
  });
  await call('logout', { token: admin });
}

$('form').addEventListener('submit', async e => {
  e.preventDefault();
  const start = $('start').value.normalize('NFKC').toUpperCase().trim();
  $('start').value = ''; $('go').disabled = true; $('rows').replaceChildren(); rows.length = 0; secrets.length = 0;
  let lock; try { lock = await navigator.wakeLock?.request('screen'); } catch { /* 画面が消えないようにする機能がない */ }
  const t = Date.now();
  try { await run(start); } catch (err) { show('–', '途中で停止', '不合格', err.message); }
  show('–', 'ここまで完了', '情報', `所要${Math.round((Date.now() - t) / 1000)}秒`);
  lock?.release?.();
  $('state').textContent = '終わりました。下の「結果をコピー」を押して、Claudeとの会話に貼り付けてください。';
  $('go').disabled = false;
});
$('copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('text').value); $('copy').textContent = 'コピーしました'; } catch { $('text').focus(); $('text').select(); }
});
if (!API) { $('go').disabled = true; $('state').textContent = 'まだ準備中です。Apps Scriptの呼び出し先が設定されていません。'; }
