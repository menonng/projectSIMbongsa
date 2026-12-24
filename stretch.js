// 맨 위에서 화면을 더 당기면 배너가 위로 이어지고, 당긴 만큼 그대로 남는다.
(() => {
  const root = document.documentElement;
  const banner = document.querySelector('.banner'), photo = banner.querySelector('img');
  let pull = 0, frame = 0, start = null, held = false, speed = 0, last = null, goal = 0;

  // 사진이 남아 있는 만큼만 펼친다
  const max = () => Math.max(0, photo.offsetHeight - (banner.offsetHeight - pull));
  const show = (value) => {
    pull = Math.min(max(), Math.max(0, value));
    root.style.setProperty('--pull', pull.toFixed(1) + 'px');
  };
  const stop = () => { cancelAnimationFrame(frame); goal = pull; };
  const blocked = () => document.querySelector('dialog[open]') || (window.visualViewport && visualViewport.scale > 1.01);

  // 손을 뗀 뒤에도 미끄러지듯 조금 더 올라간다
  function glide() {
    let before = performance.now();
    const step = (now) => {
      const dt = Math.min(32, now - before);
      before = now;
      show(pull + speed * dt);
      speed *= Math.exp(-dt / 260);
      if (speed > .03 && pull < max()) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }

  // 손가락
  addEventListener('touchstart', (e) => {
    stop();
    held = false;
    speed = 0;
    start = e.touches.length === 1 && scrollY <= 0 && !blocked()
      ? { x: e.touches[0].clientX, y: e.touches[0].clientY, pull } : null;
  }, { passive: true });

  addEventListener('touchmove', (e) => {
    if (!start) return;
    const { clientX, clientY } = e.touches[0];
    const dx = clientX - start.x, dy = clientY - start.y;
    if (!held) {
      // 아래로 내리는 중이거나 더 펼칠 것이 없으면 평소처럼 스크롤한다
      if (dy <= 0 || Math.abs(dx) > dy || scrollY > 0 || !e.cancelable || pull >= max()) {
        if (Math.hypot(dx, dy) > 4) start = null;
        return;
      }
      held = true;
      last = null;
    }
    e.preventDefault();
    const now = performance.now();
    if (last && now > last.t) speed = speed * .4 + (clientY - last.y) / (now - last.t) * .6;
    last = { y: clientY, t: now };
    show(start.pull + dy);
    scrollTo(0, Math.max(0, -dy));
  }, { passive: false });

  const end = () => {
    if (held && speed > .1 && performance.now() - last.t < 80 && !matchMedia('(prefers-reduced-motion: reduce)').matches) glide();
    start = null;
    held = false;
  };
  addEventListener('touchend', end);
  addEventListener('touchcancel', end);

  // 마우스 휠과 트랙패드
  addEventListener('wheel', (e) => {
    if (e.ctrlKey || blocked()) return;
    if (e.deltaY >= 0 || scrollY > 0) return stop();
    cancelAnimationFrame(frame);
    goal = Math.min(max(), Math.max(goal, pull) - e.deltaY * (e.deltaMode === 1 ? 16 : 1));
    const ease = () => {
      show(goal - pull < .5 ? goal : pull + (goal - pull) * .22);
      if (pull < goal) frame = requestAnimationFrame(ease);
    };
    frame = requestAnimationFrame(ease);
  }, { passive: true });

  addEventListener('resize', () => { if (pull) { stop(); show(pull); } });
})();
