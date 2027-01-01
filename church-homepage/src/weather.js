/** 첫 화면에 흩날리는 계절 장식(꽃잎, 빛, 낙엽, 눈)을 그립니다. */

const pick = (list) => list[Math.floor(Math.random() * list.length)];

function dot(context, size) {
  context.beginPath();
  context.arc(0, 0, size, 0, 7);
  context.fill();
}

function petal(context, size) {
  context.beginPath();
  context.moveTo(0, -size);
  context.bezierCurveTo(size, -size * 0.7, size * 0.8, size * 0.7, 0, size);
  context.bezierCurveTo(-size * 0.8, size * 0.7, -size, -size * 0.7, 0, -size);
  context.fill();
}

function leaf(context, size) {
  context.beginPath();
  context.moveTo(0, -size);
  context.quadraticCurveTo(size * 0.95, -size * 0.1, 0, size);
  context.quadraticCurveTo(-size * 0.95, -size * 0.1, 0, -size);
  context.fill();
  context.beginPath();
  context.moveTo(0, -size * 0.6);
  context.lineTo(0, size * 1.45);
  context.strokeStyle = context.fillStyle;
  context.lineWidth = 1;
  context.stroke();
}

function light(context, size) {
  const glow = context.createRadialGradient(0, 0, 0, 0, 0, size);
  glow.addColorStop(0, 'rgb(255 250 214 / .8)');
  glow.addColorStop(1, 'rgb(255 250 214 / 0)');
  context.fillStyle = glow;
  dot(context, size);
}

/** gap: 화면 폭 몇 px마다 하나 · size/speed: 최소~최대 · sway: 좌우 흔들림(px) · spin: 회전 속도 */
const KINDS = {
  spring: { draw: petal, colors: ['#ffe3ea', '#ffd0dc', '#fff4f6'], gap: 38, size: [4, 7], speed: [22, 42], sway: 26, spin: 0.7, alpha: 0.85 },
  summer: { draw: light, colors: ['#fff'], gap: 60, size: [5, 15], speed: [-13, -5], sway: 20, spin: 0, alpha: 0.6 },
  autumn: { draw: leaf, colors: ['#d9772b', '#c2451e', '#e2a63a', '#a8461f'], gap: 52, size: [6, 10], speed: [26, 50], sway: 34, spin: 0.9, alpha: 0.9 },
  winter: { draw: dot, colors: ['#fff'], gap: 14, size: [0.8, 2.8], speed: [22, 52], sway: 9, spin: 0, alpha: 0.75 },
};

/** 화면 밖이거나 다른 탭을 볼 때는 쉬고, '동작 줄이기'를 켠 기기에서는 그리지 않습니다. */
export function setupWeather(canvas, season) {
  const kind = KINDS[season];
  if (!canvas || !kind || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const context = canvas.getContext('2d');
  let width = 0;
  let height = 0;
  let ratio = 1;
  let items = [];
  let frame = 0;
  let last = 0;

  const create = () => {
    const depth = Math.random();
    const between = ([low, high]) => low + (high - low) * depth;
    return {
      x: Math.random() * width, y: Math.random() * height, size: between(kind.size), speed: between(kind.speed),
      color: pick(kind.colors), phase: Math.random() * 7, alpha: kind.alpha * (0.6 + depth * 0.4),
    };
  };
  const resize = () => {
    if (canvas.clientWidth === width && canvas.clientHeight === height) return;
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    ratio = Math.min(devicePixelRatio, 2);
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    items = Array.from({ length: Math.min(90, Math.round(width / kind.gap)) }, create);
  };
  const draw = (now) => {
    const seconds = Math.min(0.05, (now - last) / 1000);
    last = now;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, canvas.width, canvas.height);
    for (const item of items) {
      const edge = item.size * 2;
      item.y += item.speed * seconds;
      if (item.y > height + edge) Object.assign(item, { x: Math.random() * width, y: -edge });
      if (item.y < -edge) Object.assign(item, { x: Math.random() * width, y: height + edge });
      const time = now / 1800 + item.phase;
      const angle = time * kind.spin;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.translate(item.x + Math.sin(time) * kind.sway, item.y);
      if (kind.spin) {
        context.rotate(angle);
        // 팔랑이며 뒤집히는 것처럼 보이도록 폭을 좁혔다 넓힙니다.
        context.scale(0.45 + 0.55 * Math.abs(Math.cos(time * 0.9)), 1);
      }
      context.globalAlpha = item.alpha;
      context.fillStyle = item.color;
      kind.draw(context, item.size);
    }
    frame = requestAnimationFrame(draw);
  };

  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(frame);
    if (entry.isIntersecting) frame = requestAnimationFrame(draw);
  }).observe(canvas);
}
