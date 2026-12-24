// 물품 그림. 물품 이름과 개수를 읽어 알맞은 코트 바닥 위에 그립니다.
// 같은 물품이라도 글마다 각도와 위치가 조금씩 다릅니다.
const Art = (() => {
  let clip = 0;

  const circle = (x, y, r, attr) => `<circle cx="${x}" cy="${y}" r="${r}" ${attr}/>`;
  const put = (x, y, turn, body, size = 1) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${size})">${body}</g>`;
  const clipped = (shape, body) => {
    const id = 'clip' + (++clip);
    return `<clipPath id="${id}">${shape}</clipPath><g clip-path="url(#${id})">${body}</g>`;
  };

  /* ---------- 바닥: 가로세로 640, 가운데가 0,0 ---------- */

  const stripes = (size, a, b) => {
    let out = '';
    for (let x = -320, i = 0; x < 320; x += size, i++) out += `<rect x="${x}" y="-320" width="${size + 1}" height="640" fill="${i % 2 ? a : b}"/>`;
    return out;
  };
  const line = (d, width, color = '#FFFFFF') => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}"/>`;

  const FLOOR = {
    wood: () => {
      let joints = '';
      for (let x = -320, i = 0; x < 320; x += 24, i++) {
        for (let y = -320 + (i * 97) % 170; y < 320; y += 170) joints += `M${x} ${y}h24`;
      }
      return stripes(24, '#E2BD8B', '#DDB580') + line(joints, 1.5, '#C99C64') + line('M-320 -70H60A150 150 0 0 1 60 230H-320', 9, '#1B4332');
    },
    turf: () => stripes(64, '#6FA565', '#659B5C') + line('M-320 72H320M96 72V-320', 9),
    table: () => '<rect x="-320" y="-320" width="640" height="640" fill="#2B6480"/>' + line('M-320 104H320', 11) + line('M-52 104V-320', 4),
    mat: () => '<rect x="-320" y="-320" width="640" height="640" fill="#3E8767"/>' + line('M-104 -320V320M-76 -320V320M-104 96H320', 7),
    plain: () => '<rect x="-320" y="-320" width="640" height="640" fill="#C9CED4"/>' + line('M-320 80H320', 9)
  };

  /* ---------- 물품: 가운데가 0,0. shade는 그림자 색 ---------- */

  const basketball = (shade) => ({
    shadow: circle(0, 0, 74, `fill="${shade}"`),
    body: circle(0, 0, 74, 'fill="#C9571F"')
      + clipped(circle(0, 0, 74, ''),
        circle(-9, -11, 74, 'fill="#E37433"')
        + '<path d="M0-80V80M-80 0H80M-52-70Q-6 0-52 70M52-70Q6 0 52 70" fill="none" stroke="#33201A" stroke-width="4"/>')
  });

  const soccer = (shade) => {
    const at = (r, deg) => [r * Math.sin(deg * Math.PI / 180), -r * Math.cos(deg * Math.PI / 180)].map((v) => v.toFixed(1)).join(' ');
    const five = [0, 72, 144, 216, 288];
    let ink = `<path fill="#20262E" d="M${five.map((d) => at(25, d)).join('L')}Z`;
    let seam = '';
    for (const d of five) {
      ink += `M${at(58, d)}L${at(66, d - 21)}L${at(90, d - 19)}L${at(90, d + 19)}L${at(66, d + 21)}Z`;
      seam += `M${at(25, d)}L${at(58, d)}M${at(66, d + 21)}L${at(53, d + 36)}L${at(66, d + 51)}M${at(53, d + 36)}L${at(53, d + 36)}`;
    }
    return {
      shadow: circle(0, 0, 74, `fill="${shade}"`),
      body: circle(0, 0, 74, 'fill="#D5DADF"')
        + clipped(circle(0, 0, 74, ''), circle(-8, -10, 74, 'fill="#FFFFFF"') + line(seam, 3.5, '#20262E') + ink + '"/>')
    };
  };

  const pingpong = (shade) => ({
    shadow: circle(0, 0, 17, `fill="${shade}"`),
    body: circle(0, 0, 17, 'fill="#DADFE0"') + clipped(circle(0, 0, 17, ''), circle(-2.5, -3, 16.5, 'fill="#FFFFFF"'))
  });

  const racket = (shade) => {
    let strings = '';
    for (let i = -48; i <= 48; i += 8) strings += `M${i}-180V-20`;
    for (let i = -172; i <= -20; i += 8) strings += `M-60 ${i}H60`;
    const head = (attr) => `<ellipse cx="0" cy="-96" rx="54" ry="70" ${attr}/>`;
    return {
      shadow: head(`fill="none" stroke="${shade}" stroke-width="8"`) + line('M0-26V84', 6, shade) + `<rect x="-9" y="80" width="18" height="88" rx="4" fill="${shade}"/>`,
      body: clipped(head(''), line(strings, 1.3, '#F3F5F2'))
        + line('M0-24V84', 5, '#252B33')
        + '<path d="M-13-27L0-6L13-27Z" fill="#E8512F"/>'
        + head('fill="none" stroke="#E8512F" stroke-width="8"')
        + '<path d="M-5 74H5L9 92H-9Z" fill="#E8512F"/><rect x="-9" y="90" width="18" height="76" rx="3" fill="#F4F1EA"/>'
        + line('M-9 104L9 96M-9 118L9 110M-9 132L9 124M-9 146L9 138M-9 160L9 152', 2, '#C8C2B4')
        + '<rect x="-11" y="160" width="22" height="9" rx="2" fill="#252B33"/>'
    };
  };

  const paddle = (shade) => {
    const blade = 'M0-128C48-128 74-92 74-54C74-16 50 8 22 20L16 40H-16L-22 20C-50 8-74-16-74-54C-74-92-48-128 0-128Z';
    return {
      shadow: `<path d="${blade}" fill="${shade}"/><rect x="-14" y="30" width="28" height="92" rx="6" fill="${shade}"/>`,
      body: `<path d="${blade}" fill="#E0B57C"/>`
        + clipped(`<path d="${blade}"/>`, '<rect x="-80" y="-130" width="160" height="134" fill="#CF3A2E"/><path d="M-80-130H80V-122Q0-128-80 -20Z" fill="#DE5042"/>')
        + '<rect x="-14" y="26" width="28" height="94" rx="6" fill="#B07A45"/><rect x="-5" y="26" width="10" height="94" fill="#E0B57C"/>'
    };
  };

  const bag = (shade) => ({
    shadow: `<rect x="-100" y="-54" width="200" height="116" rx="30" fill="${shade}"/>`,
    body: '<rect x="-100" y="-54" width="200" height="116" rx="30" fill="#4E5968"/><path d="M-62-54V62M62-54V62" stroke="#39424E" stroke-width="16"/>'
      + line('M-84-4H84', 4, '#C9CED4') + line('M-54-30Q0-104 54-30', 9, '#252B33')
  });

  /* ---------- 이름 → 그림 ---------- */

  const BALLS = [[[0, 0]], [[-62, 26], [66, -24]], [[-70, 34], [74, 40], [4, -62]]];
  const LONG = [[[0, 0, 0]], [[-34, 0, -24], [36, 6, 22]], [[-62, 8, -30], [0, -6, -2], [62, 8, 28]]];
  const DOTS = [[-6, 4], [58, -34], [-70, -30], [34, 46], [-50, 52], [100, 24], [4, -62], [-112, 14], [92, 62]];

  const KINDS = [
    { name: /농구공/, floor: 'wood', shade: '#B98C55', height: 250, thing: basketball, spots: BALLS, turn: 60 },
    { name: /축구공/, floor: 'turf', shade: '#4B7C45', height: 280, thing: soccer, spots: BALLS, turn: 60 },
    { name: /탁구공/, floor: 'table', shade: '#1D4A61', height: 206, thing: pingpong, spots: null, turn: 0 },
    { name: /탁구채|탁구 ?라켓/, floor: 'table', shade: '#1D4A61', height: 320, thing: paddle, spots: LONG, turn: 24, tilt: 28 },
    { name: /라켓/, floor: 'mat', shade: '#2C6A4F', height: 386, thing: racket, spots: LONG, turn: 16, tilt: 26 },
    { name: /./, floor: 'plain', shade: '#A9B0B8', height: 240, thing: bag, spots: BALLS.slice(0, 1), turn: 12 }
  ];

  // 글마다 늘 같은 값이 나오는 난수
  function dice(seed) {
    let h = 2166136261;
    for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return () => {
      h = Math.imul(h ^ (h >>> 15), 2246822507);
      h = Math.imul(h ^ (h >>> 13), 3266489909);
      return ((h ^= h >>> 16) >>> 0) / 4294967296;
    };
  }

  // { height, svg } — 너비는 늘 320
  function draw(item, seed) {
    const kind = KINDS.find((k) => k.name.test(item));
    const roll = dice(item + seed);
    const count = Math.max(1, Number((item.match(/(\d+)\s*(개|자루|켤레)/) || [])[1]) || 1);
    const spots = kind.spots ? kind.spots[Math.min(count, kind.spots.length) - 1] : DOTS.slice(0, count);
    const height = kind.height + Math.round(roll() * 36 - 18);
    const side = roll() < 0.5 ? -1 : 1;
    const things = spots.map(([x, y, fan = 0]) => {
      const lean = (kind.tilt && spots.length === 1 ? kind.tilt * side : fan) + (roll() - 0.5) * kind.turn;
      return { x: x * side + roll() * 16 - 8, y: y + roll() * 12 - 6, lean, ...kind.thing(kind.shade) };
    });
    // 그림자는 빛 방향이 같도록 물품만 돌리고 어긋난 거리는 돌리지 않습니다.
    const size = kind.spots && spots.length === 3 ? 0.8 : 1;
    const drop = kind.spots ? [9, 12] : [5, 7];
    const shadow = ({ x, y, lean, shadow: s }) => put(x + drop[0], y + drop[1], lean, s, size);
    const body = ({ x, y, lean, body: b }) => put(x, y, lean, b, size);
    const floor = put(roll() * 50 - 25, roll() * 40 - 20, (roll() * 30 - 15).toFixed(1), `<g transform="scale(${side} 1)">${FLOOR[kind.floor]()}</g>`);
    return {
      height,
      svg: `<svg viewBox="-160 ${-height / 2} 320 ${height}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${floor}${things.map((t) => shadow(t) + `<g class="thing">${body(t)}</g>`).join('')}</svg>`
    };
  }

  // 물품이 없는 빈 코트
  draw.empty = () => `<svg viewBox="-320 -90 640 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${put(70, -62, -9, FLOOR.mat(), 1.4)}</svg>`;
  return draw;
})();
