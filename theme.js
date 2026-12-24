// 화면 모드. 'auto'면 브라우저(기기) 설정을 따르고, 바뀌면 바로 따라 바뀝니다.
// 첫 화면이 번쩍이지 않도록 <head>에서 먼저 실행합니다.
const Theme = (() => {
  const KEY = 'theme';
  const BAR = { light: '#E2BD8B', dark: '#2B2621' };   // 브라우저 주소창 색
  const system = matchMedia('(prefers-color-scheme: dark)');
  let mode = 'auto';

  function read() {
    try { mode = localStorage.getItem(KEY) || 'auto'; } catch { /* 저장소를 못 쓰면 자동 */ }
    if (!['auto', 'light', 'dark'].includes(mode)) mode = 'auto';
  }
  function apply() {
    const theme = mode === 'auto' ? (system.matches ? 'dark' : 'light') : mode;
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]').content = BAR[theme];
    for (const b of document.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
  }
  function set(next) {
    mode = next;
    try { localStorage.setItem(KEY, mode); } catch { /* 이번 방문에만 적용 */ }
    apply();
  }

  read();
  apply();
  system.addEventListener('change', apply);
  addEventListener('storage', (event) => { if (event.key === KEY) { read(); apply(); } });   // 다른 탭에서 바꾼 경우
  return { set, apply };
})();
