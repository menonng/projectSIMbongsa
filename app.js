const PAGE_SIZE = 10;
const REFRESH_MS = 15000;
const TAG = { '제보됨': 'tag-new', '확인 중': 'tag-check', '회수 완료': 'tag-done' };
const $ = (id) => document.getElementById(id);
const tabs = [...document.querySelectorAll('[data-tab]')];

let posts = [];
let tab = '전체';
let words = [];
let page = 1;
let openId = null;
let lastText = null;

function el(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

function button(label, onclick, className) {
  const node = el('button', className, label);
  node.type = 'button';
  node.onclick = onclick;
  return node;
}

/* ---------- 구글 시트 읽기 ---------- */

function parseCsv(text) {
  const rows = [[]];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',') { rows.at(-1).push(cell); cell = ''; }
    else if (c === '\n') { rows.at(-1).push(cell); cell = ''; rows.push([]); }
    else if (c !== '\r') cell += c;
  }
  rows.at(-1).push(cell);
  return rows.filter((r) => r.some((v) => v.trim()));
}

// 시트의 열 제목으로 어떤 값인지 찾습니다. 위에서부터 먼저 맞는 규칙을 씁니다.
const COLUMNS = [
  ['status', /^(처리\s*)?상태$/],
  ['note', /^(처리|보관)/],
  ['date', /타임스탬프|timestamp|등록일/i],
  ['photo', /사진/],
  ['place', /위치|장소|어디/],
  ['found', /시간|일시|언제/],
  ['memo', /내용|상세|설명|특징/],
  ['item', /물품/]
];

// "2026. 12. 23 오후 3:12:05", "2026-12-23 15:12", "12/23/2026 15:12:05" → "2026-12-23 15:12"
function toDate(value) {
  let day = value.match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/);
  if (!day) {
    const us = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (!us) return '';
    day = [0, us[3], us[1], us[2]];
  }
  const two = (n) => String(n).padStart(2, '0');
  const time = value.match(/(\d{1,2}):(\d{2})/);
  let text = [day[1], two(day[2]), two(day[3])].join('-');
  if (time) {
    let hour = Number(time[1]);
    if (/오후|PM/i.test(value)) hour = hour % 12 + 12;
    else if (/오전|AM/i.test(value)) hour %= 12;
    text += ' ' + two(hour) + ':' + time[2];
  }
  return text;
}

function fromSheet(text) {
  const [header = [], ...rows] = parseCsv(text);
  const keys = [];
  for (const title of header) {
    const rule = COLUMNS.find(([key, re]) => re.test(title.trim()) && !keys.includes(key));
    keys.push(rule ? rule[0] : null);
  }
  if (!keys.includes('item')) throw new Error('물품 열을 찾을 수 없습니다.');
  return rows
    .map((row) => {
      const post = {};
      keys.forEach((key, i) => { if (key) post[key] = (row[i] || '').trim(); });
      post.date = toDate(post.date || '');
      return post;
    })
    .filter((p) => p.item);
}

/* ---------- 화면 그리기 ---------- */

function viewRow(post) {
  const body = el('tbody');
  const add = (name, value) => body.append(el('tr', '', el('th', '', name), el('td', '', value)));
  add('발견 위치', post.place || '-');
  add('발견 시간', post.found || '-');
  if (post.memo) add('내용', post.memo);
  add('등록일시', post.date || '-');
  if (post.note) add('처리 현황', post.note);

  const photo = el('div', 'photo', '사진 없음');
  if (/^https:\/\//.test(post.photo || '')) {
    const img = el('img');
    img.alt = post.item + ' 사진';
    img.onload = () => photo.replaceWith(img);
    img.src = post.photo;
  }
  add('사진', photo);

  const cell = el('td', '', el('table', '', body), button('닫기', () => toggle(post.id), 'close'));
  cell.colSpan = 3;
  const row = el('tr', 'view', cell);
  row.id = 'view';
  return row;
}

function postRow(post) {
  const open = post.id === openId;
  const title = button(post.item);
  if (post.place) title.append(' ', el('span', '', `(${post.place})`));
  title.dataset.id = post.id;
  title.setAttribute('aria-expanded', String(open));
  if (open) title.setAttribute('aria-controls', 'view');
  const row = el('tr', open ? 'post open' : 'post',
    el('td', '', el('span', 'tag ' + TAG[post.status], post.status)),
    el('td', '', title),
    el('td', '', post.date.slice(0, 10)));
  row.onclick = () => toggle(post.id);
  return row;
}

function toggle(id) {
  openId = openId === id ? null : id;
  render();
  document.querySelector(`[data-id="${id}"]`).focus({ preventScroll: true });
}

function noneRow(...content) {
  const cell = el('td', '', ...content);
  cell.colSpan = 3;
  return el('tr', 'none', cell);
}

function render() {
  const found = posts.filter((p) => {
    const target = `${p.item} ${p.place || ''}`.toLowerCase();
    return (tab === '전체' || p.status === tab) && words.every((w) => target.includes(w));
  });
  const last = Math.max(1, Math.ceil(found.length / PAGE_SIZE));
  page = Math.min(page, last);

  for (const b of tabs) b.setAttribute('aria-pressed', String(b.dataset.tab === tab));
  $('count').textContent = `전체 ${found.length}건 (${page}/${last}쪽)`;

  const rows = found.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
    .flatMap((p) => (p.id === openId ? [postRow(p), viewRow(p)] : [postRow(p)]));
  $('list').replaceChildren(...(rows.length ? rows
    : [noneRow(words.length ? '검색 결과가 없습니다.' : '등록된 글이 없습니다.')]));

  const go = (n) => () => { page = n; openId = null; render(); };
  const first = Math.max(1, Math.min(page - 2, last - 4));
  const numbers = [];
  for (let n = first; n <= Math.min(last, first + 4); n++) {
    const b = button(String(n), go(n));
    b.setAttribute('aria-label', n + '쪽');
    if (n === page) b.setAttribute('aria-current', 'page');
    numbers.push(b);
  }
  const prev = button('이전', go(page - 1));
  const next = button('다음', go(page + 1));
  prev.disabled = page === 1;
  next.disabled = page === last;
  $('pages').replaceChildren(prev, ...numbers, next);
}

function show(list, isSample) {
  posts = list
    .map((p, i) => ({ ...p, id: (isSample ? 's' : 'r') + i, status: p.status === '숨김' || TAG[p.status] ? p.status : '제보됨' }))
    .filter((p) => p.status !== '숨김')
    .reverse()
    .sort((a, b) => b.date.localeCompare(a.date));
  $('sample').hidden = !isSample;
  render();
}

async function load() {
  if (!SHEET_ID) return show(SAMPLES, true);
  try {
    const res = await fetch(
      `https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=csv&gid=${SHEET_GID}`,
      { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const text = await res.text();
    if (text === lastText) return;
    const list = fromSheet(text);
    lastText = text;
    if (list.length) show(list, false);
    else show(SAMPLES, true);
  } catch (error) {
    console.error(error);
    // 이미 목록이 떠 있으면 그대로 두고 다음 차례에 다시 읽습니다.
    if (lastText === null) {
      $('list').replaceChildren(noneRow('목록을 불러오지 못했습니다.', el('br'), button('다시 불러오기', load)));
    }
  }
}

for (const b of tabs) b.onclick = () => { tab = b.dataset.tab; page = 1; openId = null; render(); };

$('search').onsubmit = (event) => {
  event.preventDefault();
  words = $('word').value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  page = 1;
  openId = null;
  render();
};
// 검색어를 지우면 전체 목록으로 돌아갑니다.
$('word').oninput = () => { if (!$('word').value && words.length) $('search').requestSubmit(); };

new IntersectionObserver(([entry]) => { $('dock').hidden = entry.isIntersecting; }).observe($('report'));

$('list').replaceChildren(noneRow('불러오는 중입니다.'));
load();
setInterval(() => { if (!document.hidden) load(); }, REFRESH_MS);
document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
