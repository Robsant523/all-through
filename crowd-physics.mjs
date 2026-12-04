const X = 400;
const Y = 260;
const HUB = 22;
const BLADE_HALF_WIDTH = 4;
const WALL_HALF_WIDTH = 3;
const TURN = Math.PI * 2;
const SECTOR = TURN / 4;
const OPENING = Math.PI / 5;
const STEP = 1 / 120;
export const FLOOR_CAPACITY = 144;
const HALL_CAPACITY = 36;
const CELL = 15;
const COLUMNS = 54;
const ROWS = 35;
const SHADES = ['#252722', '#686b60', '#4a4d42'];

function random(seed) {
  let bits = Math.imul(seed + 631, 0x45d9f3b);
  bits = Math.imul(bits ^ (bits >>> 16), 0x45d9f3b);
  return ((bits ^ (bits >>> 16)) >>> 0) / 4294967296;
}

function signedAngle(angle) {
  return angle - TURN * Math.round(angle / TURN);
}

function cellAt(x, y) {
  return Math.floor(y / CELL) * COLUMNS + Math.floor(x / CELL);
}

function setPolar(person, distance, bearing) {
  person.x = X + distance * Math.cos(bearing);
  person.y = Y + distance * Math.sin(bearing);
}

function moveToward(person, x, y, distance) {
  const dx = x - person.x;
  const dy = y - person.y;
  const length = Math.hypot(dx, dy);
  if (length <= distance) {
    person.x = x;
    person.y = y;
  } else {
    person.x += dx * distance / length;
    person.y += dy * distance / length;
  }
}

function walk(person, radius, dt, rotorMoving) {
  if (person.phase === 'queue') {
    const y = person.lane + Y;
    const openDistance = radius + person.size + 4;
    const threshold = X - Math.sqrt(openDistance * openDistance - person.lane * person.lane);
    const target = rotorMoving ? X - radius * 0.62 : threshold;
    moveToward(person, target, y, person.pace * dt);
    return;
  }

  if (person.phase === 'hall') {
    moveToward(person, 770, Y + person.hallLane, (person.pace + 27) * dt);
    return;
  }

  if (!rotorMoving) return;
  const dx = person.x - X;
  const dy = person.y - Y;
  const bearing = Math.atan2(dy, dx);
  const distance = Math.hypot(dx, dy);
  const headingOut = Math.abs(bearing) < OPENING - 0.12 && person.rotation > 0.18;
  const target = headingOut ? radius - person.size - WALL_HALF_WIDTH : radius * person.track;
  const advance = (headingOut ? 375 : 63) * dt;
  setPolar(person, distance + Math.max(-advance, Math.min(advance, target - distance)), bearing);
}

function resolveBlade(person, radius, distance, bearing, angle, sweep) {
  if (distance > radius + person.size + 2 || distance < HUB - person.size) return;
  const offset = (bearing - angle) - SECTOR * Math.round((bearing - angle) / SECTOR);
  const gap = Math.asin(Math.min(0.9, (person.size + BLADE_HALF_WIDTH) / distance));
  const hasSwept = sweep > 0 && offset < 0 && offset + sweep > 0;
  if (Math.abs(offset) >= gap && !hasSwept) return;
  const side = offset + sweep >= 0 ? 1 : -1;
  setPolar(person, distance, bearing - offset + side * gap);
}

function resolveHousing(person, radius, angle, sweep, rotorMoving) {
  person.x = Math.max(34, Math.min(767, person.x));
  person.y = Math.max(142, Math.min(378, person.y));

  const wallGap = person.size + WALL_HALF_WIDTH;
  if (person.phase === 'hall' && person.x >= X + radius + wallGap) return;
  let dx = person.x - X;
  let dy = person.y - Y;
  let distance = Math.hypot(dx, dy);
  let bearing = Math.atan2(dy, dx);
  if (person.phase === 'hall') {
    if (distance < radius + wallGap) setPolar(person, radius + wallGap, bearing);
    return;
  }
  const opening = OPENING - wallGap / radius;
  const atEntry = Math.abs(bearing) > Math.PI - opening;

  if (person.phase === 'queue') {
    if ((!atEntry || !rotorMoving) && distance < radius + wallGap) {
      setPolar(person, radius + wallGap, bearing);
      return;
    }
    if (distance < radius - wallGap) person.phase = 'door';
  } else if (distance > radius - wallGap) {
    distance = radius - wallGap;
    setPolar(person, distance, bearing);
  }

  if (distance < HUB + person.size) {
    distance = HUB + person.size;
    setPolar(person, distance, bearing);
  }
  resolveBlade(person, radius, distance, bearing, angle, sweep);
  dx = person.x - X;
  dy = person.y - Y;
  distance = Math.hypot(dx, dy);
  bearing = Math.atan2(dy, dx);
  if (person.phase === 'queue' && Math.abs(bearing) <= Math.PI - opening && distance < radius + wallGap) {
    setPolar(person, radius + wallGap, bearing);
  } else if (person.phase === 'door' && distance > radius - wallGap) {
    setPolar(person, radius - wallGap, bearing);
  }
}

function separate(first, second) {
  const clear = first.size + second.size + 0.6;
  const dx = second.x - first.x;
  const dy = second.y - first.y;
  const squared = dx * dx + dy * dy;
  if (squared >= clear * clear) return;

  const distance = Math.sqrt(squared);
  const half = (clear - distance) * 0.5;
  const nx = distance > 0.001 ? dx / distance : 1;
  const ny = distance > 0.001 ? dy / distance : 0;
  first.x -= nx * half;
  first.y -= ny * half;
  second.x += nx * half;
  second.y += ny * half;
}

export function createCrowd() {
  const people = [];
  const cells = new Int16Array(COLUMNS * ROWS);
  const next = new Int16Array(FLOOR_CAPACITY + HALL_CAPACITY);
  let nextId = 0;
  let lastAngle = 0;
  let lastRadius = 0;
  let lastAdmitted = null;
  let lastTarget = 0;

  function addPerson(radius, batchIndex, ready) {
    const id = nextId++;
    const lane = (random(id * 8) - 0.5) * 100;
    const size = 4.2 + random(id * 8 + 1) * 0.9;
    const person = {
      id,
      x: ready ? 44 + random(id * 8 + 2) * (X - radius - 60) : 36 + Math.floor(batchIndex / 12) * 12 + random(id * 8 + 2) * 4,
      y: Y + ((id * 5) % 12 - 5.5) * 13 + (random(id * 8 + 3) - 0.5) * 3,
      facing: 0,
      size,
      shade: SHADES[id % SHADES.length],
      pace: 59 + random(id * 8 + 4) * 18,
      lane,
      hallLane: (random(id * 8 + 5) - 0.5) * 190,
      track: 0.52 + random(id * 8 + 6) * 0.23,
      phase: 'queue',
      rotation: 0,
    };
    people.push(person);
    return person;
  }

  function stageFirstCompartment(radius, angle) {
    // Stage a few passengers before the first push so one shove moves a visible group.
    const sector = angle + SECTOR * Math.floor((-1.19 - angle) / SECTOR);
    const bearing = sector + SECTOR * 0.63;
    for (let index = 0; index < Math.min(2, people.length); index++) {
      const person = people[index];
      person.phase = 'door';
      setPolar(person, radius * (0.53 + index * 0.18), bearing);
    }
  }

  function resolvePeople() {
    cells.fill(-1);
    for (let index = 0; index < people.length; index++) {
      const first = people[index];
      const cell = cellAt(first.x, first.y);
      for (let row = -1; row <= 1; row++) {
        for (let column = -1; column <= 1; column++) {
          let other = cells[cell + row * COLUMNS + column];
          while (other >= 0) {
            separate(first, people[other]);
            other = next[other];
          }
        }
      }
      next[index] = cells[cell];
      cells[cell] = index;
    }
  }

  function integrate(radius, angle, sweep, dt) {
    const spinning = sweep > 0.00005;
    let changed = false;
    for (const person of people) {
      person.previousX = person.x;
      person.previousY = person.y;
      person.previousBearing = Math.atan2(person.y - Y, person.x - X);
      walk(person, radius, dt, spinning);
      resolveHousing(person, radius, angle, sweep, spinning);
    }
    resolvePeople();
    for (const person of people) {
      resolveHousing(person, radius, angle, 0, spinning);
      if (person.phase === 'door' && spinning) {
        const bearing = Math.atan2(person.y - Y, person.x - X);
        const rotation = signedAngle(bearing - person.previousBearing);
        person.rotation += Math.max(0, Math.min(sweep + 0.03, rotation));
      }
      const dx = person.x - person.previousX;
      const dy = person.y - person.previousY;
      if (dx * dx + dy * dy > 0.0025) {
        const target = Math.atan2(dy, dx);
        person.facing += signedAngle(target - person.facing) * 0.16;
        changed = true;
      }
    }
    return changed;
  }

  function releaseIntoHall(person, radius, index) {
    const bearing = Math.atan2(person.y - Y, person.x - X);
    const exitAngle = Math.abs(bearing) < OPENING - 0.1 ? bearing : person.lane / radius;
    // A high-capacity sweep can clear an entire visible queue in one frame.
    // Place that batch at the exit so all departures keep walking even if the rotor stops.
    setPolar(person, radius + person.size + WALL_HALF_WIDTH + Math.floor(index / 8) * 12, exitAngle);
    person.phase = 'hall';
  }

  function reconcileQueue(target, admissions, radius, initial) {
    // Allocate an admission to a real pedestrian, starting with the compartment nearest the exit.
    const waiting = people.filter((person) => person.phase !== 'hall');
    let hallSpace = HALL_CAPACITY - (people.length - waiting.length);
    if (admissions > 0) {
      waiting.sort((a, b) => Number(b.phase === 'door') - Number(a.phase === 'door') || b.x - a.x);
    }
    const leaving = Math.min(admissions, waiting.length);
    const removed = new Set();
    for (let index = 0; index < leaving; index++) {
      const person = waiting[index];
      if (hallSpace > 0) {
        releaseIntoHall(person, radius, index);
        hallSpace--;
      } else {
        removed.add(person);
      }
    }
    // An arrival and its admission can occur within a single animation frame.
    const sameFrame = Math.min(hallSpace, admissions - leaving);
    for (let index = 0; index < sameFrame; index++) {
      const person = addPerson(radius, index, false);
      releaseIntoHall(person, radius, leaving + index);
    }
    const remaining = waiting.length - leaving;
    for (let index = leaving + target; index < waiting.length; index++) removed.add(waiting[index]);
    if (removed.size) {
      for (let index = people.length - 1; index >= 0; index--) {
        if (removed.has(people[index])) people.splice(index, 1);
      }
    }
    for (let index = 0; index < target - remaining; index++) addPerson(radius, index, initial);
  }

  function update({ angle, radius, dt, count, admitted, finished }) {
    const target = Math.min(FLOOR_CAPACITY, Math.max(0, Math.floor(count)));
    const initial = lastAdmitted === null;
    let changed = lastRadius !== radius || target !== lastTarget || admitted !== lastAdmitted;
    if (finished) {
      changed ||= people.length > 0;
      people.length = 0;
    } else if (initial || target !== lastTarget || admitted !== lastAdmitted) {
      reconcileQueue(target, initial ? 0 : Math.max(0, admitted - lastAdmitted), radius, initial);
      if (initial) stageFirstCompartment(radius, angle);
    }
    if (initial || dt <= 0) lastAngle = angle;
    if (dt > 0 && people.length > 0) {
      const elapsed = Math.min(0.25, dt);
      // The rotor only advances clockwise. A wrap from 2π to 0 is a small move.
      const travel = Math.max(0, signedAngle(angle - lastAngle));
      const steps = Math.ceil(elapsed / STEP);
      const sweep = travel / steps;
      for (let index = 1; index <= steps; index++) {
        if (integrate(radius, lastAngle + sweep * index, sweep, elapsed / steps)) changed = true;
      }
      for (let index = people.length - 1; index >= 0; index--) {
        const person = people[index];
        if (person.phase === 'hall' && person.x >= 756) {
          people.splice(index, 1);
          changed = true;
        }
      }
    }
    lastAngle = angle;
    lastRadius = radius;
    lastAdmitted = admitted;
    lastTarget = target;
    return changed;
  }

  return { update, people };
}
