const PAGE_SIZE = 24;
const REFRESH_MS = 15000;
const TAG = { '제보됨': 'new', '확인 중': 'check', '회수 완료': 'done' };
const $ = (id) => document.getElementById(id);
const tabs = [...document.querySelectorAll('[data-tab]')];

let posts = [];
let tab = '전체';
let limit = PAGE_SIZE;
let lastText = null;
let known = null;   // 이미 본 글. 열어 둔 동안 새로 들어온 글을 알아보는 데 씁니다.

const calm = matchMedia('(prefers-reduced-motion: reduce)');
function morph(change) {
  if (document.startViewTransition && !calm.matches) return document.startViewTransition(change);
  change();
}

function el(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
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

/* ---------- 벽 ---------- */

// 사진이 있으면 사진을, 없으면 물품 그림을 넣습니다.
function picture(post) {
  const box = el('div', 'picture');
  const art = Art(post.item, post.date);
  box.innerHTML = art.svg;
  box.style.aspectRatio = `320 / ${art.height}`;
  if (/^https:\/\//.test(post.photo || '')) {
    const img = el('img');
    img.alt = post.item + ' 사진';
    img.onload = () => { box.replaceChildren(img); box.style.aspectRatio = ''; arrange(); };
    img.src = post.photo;
  }
  return box;
}

const dayText = (date) => date ? `${Number(date.slice(5, 7))}월 ${Number(date.slice(8, 10))}일` : '';

function card(post) {
  const cover = picture(post);
  const node = el('button', `card ${TAG[post.status]}${post.fresh ? ' fresh' : ''}`,
    cover,
    el('strong', '', post.item),
    ...(post.place ? [el('span', 'place', post.place)] : []),
    el('span', 'foot', el('span', 'tag', post.status), el('span', 'day', dayText(post.date))));
  node.type = 'button';
  node.setAttribute('aria-haspopup', 'dialog');
  node.onclick = () => openPost(post, cover);
  return node;
}

// 가장 짧은 줄 아래에 차례로 붙입니다.
function arrange() {
  const wall = $('wall');
  const cards = [...wall.children];
  const width = wall.clientWidth;
  const gap = width < 700 ? 10 : 20;
  const columns = width < 700 ? 2 : width < 1000 || cards.length < 9 ? 3 : 4;
  const size = (width - gap * (columns - 1)) / columns;
  const bottoms = Array(columns).fill(0);
  for (const node of cards) node.style.width = size + 'px';
  const heights = cards.map((node) => node.offsetHeight);
  cards.forEach((node, i) => {
    const column = bottoms.indexOf(Math.min(...bottoms));
    node.style.left = column * (size + gap) + 'px';
    node.style.top = bottoms[column] + 'px';
    bottoms[column] += heights[i] + gap;
  });
  wall.style.height = Math.max(0, ...bottoms) + 'px';
}

function notice(...content) {
  $('notice').replaceChildren(...content);
  $('notice').hidden = !content.length;
}

function render() {
  const words = $('word').value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const found = posts.filter((p) => {
    const target = `${p.item} ${p.place || ''}`.toLowerCase();
    return words.every((w) => target.includes(w));
  });
  const inTab = (name) => found.filter((p) => name === '전체' || p.status === name);
  for (const b of tabs) {
    b.setAttribute('aria-pressed', String(b.dataset.tab === tab));
    b.lastElementChild.textContent = inTab(b.dataset.tab).length;
  }
  const shown = inTab(tab);
  $('wall').replaceChildren(...shown.slice(0, limit).map(card));
  $('more').hidden = shown.length <= limit;
  if (shown.length) notice();
  else if (words.length) notice('찾는 물품이 없습니다. 다른 이름으로 검색해 보세요.');
  else if (posts.length) notice(`'${tab}' 상태인 물품이 없습니다.`);
  else {
    const court = el('div', 'court');
    court.innerHTML = Art.empty();
    notice(court, el('strong', '', '아직 올라온 제보가 없습니다'), el('span', '', '코트나 복도에 놓인 공용 물품을 보셨다면 제보해 주세요.'));
  }
  $('notice').classList.toggle('blank', !posts.length && !words.length);
  arrange();
}

/* ---------- 글 하나 보기 ---------- */

// 누른 글의 그림이 커지면서 열리고, 닫으면 제자리로 돌아갑니다.
function openPost(post, cover) {
  const info = el('dl');
  const add = (name, value) => info.append(el('dt', '', name), el('dd', '', value));
  add('상태', el('span', 'tag', post.status));
  add('발견 위치', post.place || '적지 않음');
  add('발견 시간', post.found || '적지 않음');
  add('등록일', post.date || '적지 않음');
  if (post.note) add('처리 현황', post.note);

  const title = el('h2', '', post.item);
  title.id = 'post-title';
  const close = el('button', 'close', '닫기');
  close.type = 'button';
  close.onclick = closePost;
  const large = picture(post);
  const hasPhoto = /^https:\/\//.test(post.photo || '');
  const text = el('div', 'text', title, ...(post.memo ? [el('p', '', post.memo)] : []), info,
    ...(hasPhoto ? [] : [el('small', '', '물품 종류를 나타낸 그림이며 실제 사진이 아닙니다.')]), close);

  $('post').cover = cover;
  cover.classList.add('moving');
  morph(() => {
    cover.classList.remove('moving');
    large.classList.add('moving');
    $('post').className = TAG[post.status];
    $('post').replaceChildren(large, text);
    $('post').showModal();
    $('post').scrollTop = 0;
  });
}

function closePost() {
  const { cover } = $('post');
  const moving = morph(() => {
    $('post').close();
    cover.classList.add('moving');
  });
  const settle = () => cover.classList.remove('moving');
  if (moving) moving.finished.finally(settle);
  else settle();
}
$('post').onclick = (event) => { if (event.target === $('post')) closePost(); };
$('post').oncancel = (event) => { event.preventDefault(); closePost(); };

/* ---------- 불러오기 ---------- */

function show(list) {
  posts = list
    .map((p) => ({ ...p, status: p.status === '숨김' || TAG[p.status] ? p.status : '제보됨' }))
    .filter((p) => p.status !== '숨김')
    .reverse()
    .sort((x, y) => y.date.localeCompare(x.date));
  const key = (p) => p.date + p.item;
  for (const p of posts) p.fresh = known !== null && !known.has(key(p));
  known = new Set(posts.map(key));
  render();
  for (const p of posts) p.fresh = false;
}

async function load() {
  try {
    const res = await fetch(
      `https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=csv&gid=${SHEET_GID}`,
      { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const text = await res.text();
    if (text === lastText) return;
    const list = fromSheet(text);
    lastText = text;
    show(list);
  } catch (error) {
    console.error(error);
    // 이미 글이 떠 있으면 그대로 두고 다음 차례에 다시 읽습니다.
    if (lastText === null) {
      const retry = el('button', '', '다시 불러오기');
      retry.type = 'button';
      retry.onclick = load;
      notice('제보를 불러오지 못했습니다.', retry);
    }
  }
}

for (const b of document.querySelectorAll('[data-mode]')) b.onclick = () => morph(() => Theme.set(b.dataset.mode));
Theme.apply();

for (const b of tabs) b.onclick = () => { tab = b.dataset.tab; limit = PAGE_SIZE; render(); };
$('word').oninput = () => { limit = PAGE_SIZE; render(); };
$('more').onclick = () => { limit += PAGE_SIZE; render(); };

let lastWidth = 0;
new ResizeObserver(([entry]) => {
  if (entry.contentRect.width === lastWidth) return;
  lastWidth = entry.contentRect.width;
  arrange();
}).observe($('wall'));
document.fonts.addEventListener('loadingdone', arrange);
new IntersectionObserver(([entry]) => { $('dock').hidden = entry.isIntersecting; }).observe($('report'));

load();
setInterval(() => { if (!document.hidden) load(); }, REFRESH_MS);
document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
