import { createCrowd } from './crowd-physics.mjs';

const WIDTH = 800;
const HEIGHT = 520;
const CENTER = { x: WIDTH / 2, y: HEIGHT / 2 };
const CIRCLE = Math.PI * 2;
const SECTOR = CIRCLE / 4;
const INK = '#1f211d';
const SOFT_INK = '#64665d';
const PAPER = '#f5f3e9';
const RULE = '#afafa2';
const STRIPE = '#e7e6db';
const SIGNAL = '#f0cc49';
const STILL_ANGLE = Math.PI / 8;
const STILL_QUEUE = Array.from({ length: 42 }, (_, index) => {
  const column = Math.floor(index / 7);
  const row = index % 7;
  return {
    x: 83 + column * 26 + (index * 29) % 11 - 5,
    y: CENTER.y + (row - 3) * (20 - column) + (index * 19) % 13 - 6,
    facing: ((index * 11) % 7 - 3) * 0.085,
    size: 4.2 + (index % 5) * 0.18,
    shade: [INK, SOFT_INK, '#4a4d42'][index % 3],
  };
});

function segment(ctx, x1, y1, x2, y2, color, width = 1) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke();
}

function circle(ctx, x, y, radius, fill) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, CIRCLE);
  ctx.fillStyle = fill;
  ctx.fill();
}

function arc(ctx, radius, start, end, color, width) {
  ctx.beginPath();
  ctx.arc(CENTER.x, CENTER.y, radius, start, end);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function label(ctx, words, x, y, size, color = INK, align = 'left') {
  ctx.font = '700 ' + size + 'px ui-monospace, monospace';
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.fillText(words, x, y);
}

function plot(radius, angle) {
  return {
    x: CENTER.x + Math.cos(angle) * radius,
    y: CENTER.y + Math.sin(angle) * radius,
  };
}

function person(ctx, x, y, facing, size, color) {
  const headX = Math.cos(facing) * size * 0.7;
  const headY = Math.sin(facing) * size * 0.7;
  ctx.beginPath();
  ctx.ellipse(x, y, size * 0.8, size * 1.03, facing, 0, CIRCLE);
  ctx.fillStyle = color;
  ctx.fill();
  circle(ctx, x + headX, y + headY, size * 0.62, INK);
}

function makeFloor() {
  const floor = document.createElement('canvas');
  floor.width = WIDTH * 2;
  floor.height = HEIGHT * 2;
  const ctx = floor.getContext('2d');
  ctx.scale(2, 2);
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  for (let y = 22; y < HEIGHT - 16; y += 15) {
    for (let x = 24; x < WIDTH - 16; x += 15) {
      circle(ctx, x, y, 0.66, '#acaca0');
    }
  }

  ctx.fillStyle = '#eeede2';
  ctx.fillRect(28, 128, 744, 264);
  ctx.fillStyle = STRIPE;
  ctx.fillRect(28, 128, 744, 12);
  ctx.fillRect(28, 380, 744, 12);
  for (let x = 33; x < 760; x += 14) {
    segment(ctx, x, 139, x + 9, 129, RULE);
    segment(ctx, x, 391, x + 9, 381, RULE);
  }

  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.strokeRect(28, 29, 744, 462);
  segment(ctx, 28, 98, 772, 98, INK);
  segment(ctx, 28, 421, 772, 421, INK);
  segment(ctx, 400, 29, 400, 98, INK);
  segment(ctx, 400, 421, 400, 491, INK);

  ctx.setLineDash([4, 7]);
  for (const row of [196, 224, 260, 296, 324]) {
    segment(ctx, 47, row, 266, row, RULE);
    segment(ctx, 534, row, 753, row, RULE);
  }
  ctx.setLineDash([]);

  for (const [start, end, y] of [[48, 114, 450], [688, 752, 450]]) {
    segment(ctx, start, y, end, y, INK, 2);
    segment(ctx, start, y + 11, end, y + 11, INK, 2);
    for (let x = start; x <= end; x += 8) {
      segment(ctx, x, y + 10, x, y + 17, SOFT_INK);
    }
  }

  label(ctx, 'QUEUE SIDE', 47, 74, 22);
  label(ctx, 'ARRIVAL HALL', 753, 74, 22, INK, 'right');
  return floor;
}

function drawChamber(ctx, radius, rotor, moving) {
  const { x, y } = CENTER;

  segment(ctx, x, 99, x, y - radius - 4, INK, 3);
  segment(ctx, x, y + radius + 4, x, 420, INK, 3);
  circle(ctx, x, y, radius + 14, PAPER);
  arc(ctx, radius + 14, 0, CIRCLE, RULE, 1);

  for (let i = 0; i < 48; i++) {
    const position = i * CIRCLE / 48;
    const isMajor = i % 6 === 0;
    const inner = plot(radius + (isMajor ? 6 : 9), position);
    const outer = plot(radius + 13, position);
    segment(ctx, inner.x, inner.y, outer.x, outer.y, isMajor ? INK : RULE);
  }

  circle(ctx, x, y, radius, '#e8e8dd');
  for (let i = 0; i < 4; i++) {
    const start = rotor + i * SECTOR;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.arc(x, y, radius - 4, start + 0.012, start + SECTOR - 0.012);
    ctx.closePath();
    ctx.fillStyle = i === 0 && moving ? SIGNAL : (i === 1 ? PAPER : '#e2e2d6');
    ctx.fill();
  }

  // The missing side segments are the entry and exit openings.
  arc(ctx, radius, Math.PI * 0.20, Math.PI * 0.80, INK, 6);
  arc(ctx, radius, Math.PI * 1.20, Math.PI * 1.80, INK, 6);
}

function drawVanes(ctx, radius, angle) {
  const { x, y } = CENTER;
  for (let i = 0; i < 4; i++) {
    const bladeAngle = angle + i * SECTOR;
    const tip = plot(radius - 3, bladeAngle);
    const start = plot(22, bladeAngle);
    segment(ctx, x, y, tip.x, tip.y, INK, 8);
    segment(ctx, start.x, start.y, tip.x, tip.y, '#6f7066', 1);
    circle(ctx, tip.x, tip.y, 5.5, INK);
  }
  circle(ctx, x, y, 22, INK);
  circle(ctx, x, y, 17, PAPER);
  circle(ctx, x, y, 12, INK);
  const pin = plot(7.5, angle);
  circle(ctx, pin.x, pin.y, 2.8, SIGNAL);
}

function drawStatus(ctx, isMoving, isFinished, reducedMotion) {
  ctx.fillStyle = isMoving || isFinished ? INK : PAPER;
  ctx.fillRect(324, 441, 152, 31);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1;
  ctx.strokeRect(324, 441, 152, 31);
  const activity = isMoving ? 'IN MOTION' : 'AT REST';
  const text = isFinished ? 'GOAL REACHED' : reducedMotion ? 'MOTION REDUCED' : activity;
  const textColor = isMoving || isFinished ? SIGNAL : INK;
  label(ctx, text, CENTER.x, 461, 15, textColor, 'center');
}

export function createDoorView(canvas) {
  const ctx = canvas.getContext('2d');
  const floor = makeFloor();
  let crowd = createCrowd();
  let bounds = canvas.getBoundingClientRect();
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(([entry]) => { bounds = entry.contentRect; }).observe(canvas);
  }
  let lastStillFrame;
  let wasReduced = false;

  function draw(state, stats, dt = 0, reducedMotion = false) {
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    const width = Math.max(1, Math.round(bounds.width * dpr));
    const height = Math.max(1, Math.round(bounds.height * dpr));
    const angle = reducedMotion ? STILL_ANGLE : state.angle;
    const moving = !reducedMotion && Math.abs(state.speed) > 0.08 && !state.finished;
    const radius = 120 + state.tier * 4.5;
    let crowdMoved = false;
    if (!reducedMotion) {
      const crowdScale = Math.log10(1 + stats.capacity);
      const arrivalScale = Math.log10(1 + stats.arrivalRate);
      const count = Math.min(176, 28 + Math.round(state.tier * 13 + arrivalScale * 6 + crowdScale * 5));
      // Rebase collision detection after any rotation that happened off screen.
      crowdMoved = crowd.update({ angle, radius, dt: wasReduced ? 0 : dt, count, finished: state.finished });
    }
    wasReduced = reducedMotion;

    // Canvas state is stable once the rotor and crowd have both settled.
    const stillFrame = !moving && crowdMoved === false
      ? [width, height, angle, radius, state.finished, reducedMotion].join(':')
      : null;
    if (stillFrame && lastStillFrame === stillFrame) return;
    lastStillFrame = stillFrame;

    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const scale = Math.min(width / WIDTH, height / HEIGHT);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, width, height);
    ctx.setTransform(scale, 0, 0, scale, (width - WIDTH * scale) / 2, (height - HEIGHT * scale) / 2);
    ctx.drawImage(floor, 0, 0, WIDTH, HEIGHT);

    drawChamber(ctx, radius, angle, moving);
    if (!state.finished) {
      const people = reducedMotion ? STILL_QUEUE : crowd.people;
      for (const pedestrian of people) {
        person(ctx, pedestrian.x, pedestrian.y, pedestrian.facing, pedestrian.size, pedestrian.shade);
      }
    }
    drawVanes(ctx, radius, angle);
    drawStatus(ctx, moving, state.finished, reducedMotion);
  }

  function reset() {
    crowd = createCrowd();
    lastStillFrame = undefined;
    wasReduced = false;
  }

  return { draw, reset };
}
