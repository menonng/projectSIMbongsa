// 맨 위에서 화면을 더 당기면 배너가 늘어났다가, 놓으면 제자리로 돌아온다.
(() => {
  const root = document.documentElement;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const MAX = 240;            // 최대로 늘어나는 높이(px)
  let pull = 0, speed = 0, frame = 0, start = null, held = false, wheelEnd = 0;

  const show = (value) => {
    pull = value;
    if (value) root.style.setProperty('--pull', value.toFixed(1) + 'px');
    else root.style.removeProperty('--pull');
  };
  // 많이 당길수록 뻑뻑해진다
  const rubber = (distance) => MAX * (1 - 1 / (distance * .6 / MAX + 1));
  const blocked = () => calm.matches || document.querySelector('dialog[open]') || (window.visualViewport && visualViewport.scale > 1.01);

  function release() {
    held = false;
    cancelAnimationFrame(frame);
    let last = performance.now();
    speed = 0;
    const step = (now) => {
      const dt = Math.min(.032, (now - last) / 1000);
      last = now;
      speed += (-260 * pull - 26 * speed) * dt;
      const next = pull + speed * dt;
      if (next < .5 && Math.abs(speed) < 20 || next < 0) return show(0);
      show(next);
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }

  // 손가락
  addEventListener('touchstart', (e) => {
    start = e.touches.length === 1 && scrollY <= 0 && !blocked() ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
    if (!start && held) release();
  }, { passive: true });

  addEventListener('touchmove', (e) => {
    if (!start) return;
    const dx = e.touches[0].clientX - start.x, dy = e.touches[0].clientY - start.y;
    if (!held) {
      if (dy <= 0 || Math.abs(dx) > dy || scrollY > 0) { if (Math.hypot(dx, dy) > 4) start = null; return; }
      if (!e.cancelable) { start = null; return; }
      cancelAnimationFrame(frame);
      held = true;
    }
    if (e.cancelable) e.preventDefault();
    show(rubber(Math.max(0, dy)));
  }, { passive: false });

  const end = () => { start = null; if (held) release(); };
  addEventListener('touchend', end);
  addEventListener('touchcancel', end);

  // 마우스 휠과 트랙패드
  let wheel = 0;
  addEventListener('wheel', (e) => {
    if (e.ctrlKey || e.deltaY >= 0 || scrollY > 0 || blocked()) return;
    if (!pull) wheel = 0;
    cancelAnimationFrame(frame);
    const px = -e.deltaY * (e.deltaMode === 1 ? 16 : 1);
    wheel = Math.min(700, wheel + Math.min(px, 120) * .7);
    const goal = rubber(wheel);
    const ease = () => {
      show(pull + (goal - pull) * .25);
      if (goal - pull > .5) frame = requestAnimationFrame(ease);
    };
    frame = requestAnimationFrame(ease);
    clearTimeout(wheelEnd);
    wheelEnd = setTimeout(() => { wheel = 0; release(); }, 130);
  }, { passive: true });
})();
