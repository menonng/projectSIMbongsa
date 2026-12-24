const PAGE_SIZE = 15;
const TAG = { '제보됨': 'tag-new', '확인 중': 'tag-check', '회수 완료': 'tag-done' };
const $ = (id) => document.getElementById(id);
const tabs = [...document.querySelectorAll('[data-tab]')];

let posts = [];
let tab = '전체';
let limit = PAGE_SIZE;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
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

// "2026. 12. 23 오후 3:12:05", "2026-12-23", "12/23/2026 15:12:05"
function toDate(value) {
  let m = value.match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/);
  if (!m) {
    const us = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (!us) return '';
    m = [0, us[3], us[1], us[2]];
  }
  return [m[1], m[2].padStart(2, '0'), m[3].padStart(2, '0')].join('-');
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
    .filter((p) => p.item && p.status !== '숨김');
}

/* ---------- 화면 그리기 ---------- */

function dateNode(date) {
  const node = el('span', 'date');
  const [y, m, d] = date.split('-');
  if (d) node.append(el('span', 'year', y + '.'), m + '.' + d);
  return node;
}

function detailNode(post) {
  const box = el('div', 'detail');
  const dl = el('dl');
  const lines = [
    ['발견 위치', post.place || '적지 않음'],
    ['발견 시간', post.found || '적지 않음'],
    ['내용', post.memo],
    ['처리 현황', post.note]
  ];
  for (const [name, value] of lines) {
    if (value) dl.append(el('dt', '', name), el('dd', '', value));
  }
  const photo = el('div', 'photo', '등록된 사진 없음');
  if (/^https:\/\//.test(post.photo || '')) {
    const img = el('img');
    img.alt = post.item + ' 사진';
    img.onload = () => photo.replaceChildren(img);
    img.src = post.photo;
  }
  box.append(dl, photo);
  return box;
}

function rowNode(post, index) {
  const li = el('li');
  const row = el('button', 'row');
  row.type = 'button';
  row.setAttribute('aria-expanded', 'false');

  const text = el('span', 'text');
  text.append(el('span', 'item', post.item));
  if (post.place) text.append(el('span', 'place', post.place));
  row.append(el('span', 'tag ' + TAG[post.status], post.status), text, dateNode(post.date), el('span', 'arrow'));

  row.onclick = () => {
    const open = row.getAttribute('aria-expanded') === 'true';
    row.setAttribute('aria-expanded', String(!open));
    if (open) {
      li.lastChild.remove();
      row.removeAttribute('aria-controls');
    } else {
      const detail = detailNode(post);
      detail.id = 'detail-' + index;
      row.setAttribute('aria-controls', detail.id);
      li.append(detail);
    }
  };
  li.append(row);
  return li;
}

function render() {
  const words = $('search').value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const found = posts.filter((p) => {
    const target = [p.item, p.place].join(' ').toLowerCase();
    return words.every((w) => target.includes(w));
  });
  for (const button of tabs) {
    const name = button.dataset.tab;
    button.setAttribute('aria-pressed', String(name === tab));
    button.lastElementChild.textContent = found.filter((p) => name === '전체' || p.status === name).length;
  }
  const shown = found.filter((p) => tab === '전체' || p.status === tab);
  $('list').replaceChildren(...shown.slice(0, limit).map(rowNode));
  $('more').hidden = shown.length <= limit;
  $('message').textContent = shown.length ? ''
    : words.length ? '검색 결과가 없습니다. 다른 물품명이나 위치로 찾아보세요.'
    : '등록된 제보가 없습니다.';
}

function show(list) {
  posts = list
    .map((p) => ({ ...p, status: TAG[p.status] ? p.status : '제보됨' }))
    .reverse()
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  render();
}

async function load() {
  if (!SHEET_CSV_URL) {
    $('sample').hidden = !IS_SAMPLE;
    return show(POSTS);
  }
  $('message').textContent = '제보 목록을 불러오는 중입니다.';
  try {
    const res = await fetch(SHEET_CSV_URL);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    show(fromSheet(await res.text()));
  } catch (error) {
    console.error(error);
    const retry = el('button', '', '다시 불러오기');
    retry.type = 'button';
    retry.onclick = load;
    $('message').replaceChildren('목록을 불러오지 못했습니다. ', retry);
  }
}

for (const button of tabs) {
  button.onclick = () => { tab = button.dataset.tab; limit = PAGE_SIZE; render(); };
}
$('search').oninput = () => { limit = PAGE_SIZE; render(); };
$('more').onclick = () => { limit += PAGE_SIZE; render(); };

new IntersectionObserver(([entry]) => { $('dock').hidden = entry.isIntersecting; }).observe($('report'));

load();
