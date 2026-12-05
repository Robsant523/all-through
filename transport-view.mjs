const INK = '#252721';
const PAVEMENT = '#dbdccf';
const ROOF = '#f5f3e9';
const GLASS = '#68736f';
const SIGNAL = '#f0cc49';

const stops = {
  'walk-ins': { x: 38, y: 269 },
  buses: { x: 91, y: 184 },
  trains: { x: 100, y: 233 },
  planes: { x: 95, y: 338 },
};

export function routeOrigin(id) {
  return stops[id] ?? stops['walk-ins'];
}

function stripe(ctx, points, color, width) {
  ctx.beginPath();
  ctx.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function body(ctx, x, y, width, height, radius, color = ROOF) {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function bus(ctx) {
  ctx.fillStyle = INK;
  for (const x of [-27, 6]) {
    ctx.fillRect(x, -10, 8, 3);
    ctx.fillRect(x, 7, 8, 3);
  }
  body(ctx, -32, -8, 52, 16, 4);
  ctx.fillStyle = GLASS;
  ctx.fillRect(12, -5.7, 4.8, 11.4);
  for (let x = -26; x < 7; x += 8) {
    ctx.fillRect(x, -7, 6, 2.8);
    ctx.fillRect(x, 4.2, 6, 2.8);
  }
  ctx.fillStyle = SIGNAL;
  ctx.fillRect(-11, -2.5, 15, 5);
  ctx.fillStyle = INK;
  ctx.fillRect(-24, -1.5, 8, 3);
}

function train(ctx) {
  ctx.fillStyle = INK;
  ctx.fillRect(-50, -2, 54, 4);
  for (const x of [-53, -29]) {
    body(ctx, x, -7.5, 21, 15, 2.5);
    ctx.fillStyle = GLASS;
    for (let i = 2; i < 18; i += 6) {
      ctx.fillRect(x + i, -6.5, 4, 2.5);
      ctx.fillRect(x + i, 4, 4, 2.5);
    }
  }
  body(ctx, -5, -8, 26, 16, [2, 8, 8, 2], SIGNAL);
  ctx.fillStyle = GLASS;
  ctx.fillRect(8, -5, 4, 10);
  stripe(ctx, [-1, 0, 5, 0], INK, 1.5);
}

function plane(ctx) {
  // The swept wings, paired engines and narrow tail retain their silhouette at phone sizes.
  body(ctx, -4, -14, 9, 3.3, 1.6, GLASS);
  body(ctx, -4, 10.7, 9, 3.3, 1.6, GLASS);
  ctx.beginPath();
  ctx.moveTo(24, 0);
  ctx.quadraticCurveTo(19, -4.3, 4, -3.1);
  ctx.lineTo(-9, -22);
  ctx.lineTo(-15, -22);
  ctx.lineTo(-8, -3);
  ctx.lineTo(-21, -2);
  ctx.lineTo(-26, -9);
  ctx.lineTo(-29, -9);
  ctx.lineTo(-27, 0);
  ctx.lineTo(-29, 9);
  ctx.lineTo(-26, 9);
  ctx.lineTo(-21, 2);
  ctx.lineTo(-8, 3);
  ctx.lineTo(-15, 22);
  ctx.lineTo(-9, 22);
  ctx.lineTo(4, 3.1);
  ctx.quadraticCurveTo(19, 4.3, 24, 0);
  ctx.closePath();
  ctx.fillStyle = ROOF;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  stripe(ctx, [13, -2, 16, 0, 13, 2], GLASS, 2.2);
  stripe(ctx, [-25, 0, -17, 0], SIGNAL, 3);
}

const routes = [
  { id: 'buses', x: 79, y: 170, period: 4, offset: 0, draw: bus },
  { id: 'trains', x: 84, y: 219, period: 6, offset: 2, draw: train },
  { id: 'planes', x: 77, y: 348, period: 8, offset: 4, draw: plane },
];

function drawStop(ctx, id, y) {
  ctx.fillStyle = PAVEMENT;
  ctx.fillRect(28, y - 12, 80, 24);
  if (id === 'trains') {
    ctx.fillStyle = '#989b90';
    for (let x = 30; x < 106; x += 7) ctx.fillRect(x, y - 6, 2, 12);
    stripe(ctx, [28, y - 4, 107, y - 4], GLASS, 1.2);
    stripe(ctx, [28, y + 4, 107, y + 4], GLASS, 1.2);
  } else {
    ctx.setLineDash([5, 5]);
    stripe(ctx, [28, y, 102, y], id === 'planes' ? '#a49b5d' : ROOF, 1.8);
    ctx.setLineDash([]);
  }
  const stop = routeOrigin(id);
  stripe(ctx, [stop.x - 12, stop.y, stop.x + 4, stop.y], '#89742b', 2);
}

export function drawTransport(ctx, state, reducedMotion = false) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(28, 128, 85, 264);
  ctx.clip();
  for (const route of routes) {
    if (!state.transportLevels[route.id]) continue;
    drawStop(ctx, route.id, route.y);
    // Exchanges happen between the one-second passenger drops. At each drop the
    // vehicle is alongside its platform, including in reduced-motion mode.
    const batch = Math.floor(state.journey.clock - state.arrivalElapsed + 1e-7);
    const changing = (batch + route.offset) % route.period === route.period - 1;
    const exchange = changing && !reducedMotion && !state.finished ? state.arrivalElapsed : 0;
    const offset = 84 * Math.sin(Math.PI * exchange) ** 2;
    ctx.save();
    ctx.translate(route.x - offset, route.y);
    route.draw(ctx);
    ctx.restore();
  }
  ctx.restore();
}
