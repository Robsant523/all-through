import { APPROACH_SECONDS, RIDE_ANGLE } from './simulation.mjs';
import { routeOrigin } from './transport-view.mjs';

export const FLOOR_CAPACITY = 3000;
const HALL_CAPACITY = FLOOR_CAPACITY;
const X = 400;
const Y = 260;
const TURN = 2 * Math.PI;
const ROUTES = ['walk-ins', 'buses', 'trains', 'planes'];
const SHADES = ['#252722', '#686b60', '#4a4d42'];
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const lerp = (a, b, t) => a + (b - a) * t;

export function chamberRadius(tier) {
  return 120 + tier * 4.5;
}

export function queueLayout(count, radius) {
  const pitch = clamp(Math.sqrt(20_000 / Math.max(1, count)), 1.9, 11);
  const rows = Math.floor(145 / pitch);
  const cols = Math.max(1, Math.ceil(count / rows));
  const front = X - radius - 10;
  return { pitch, rows, cols, front, depth: Math.min(pitch, (front - 113) / cols) };
}

export function queuePlace(person, index, layout) {
  const row = index % layout.rows;
  const column = Math.floor(index / layout.rows);
  const lane = row % 2 ? -(row + 1) / 2 : row / 2;
  const spread = 0.84 + 0.5 * column / layout.cols;
  person.targetX = layout.front - column * layout.depth;
  person.targetY = Y + 18 + lane * layout.pitch * spread;
}

function groupOf(id, groups) {
  for (const group of groups) {
    if (id >= group.first && id < group.first + group.count) return group;
  }
}

// Interleave the routes so all operating services are visible at the start of
// even a very large simultaneous batch. Every route contributes its exact count.
function arrivalSlot(group, id) {
  if (!group) return { route: ROUTES[0], index: 0, count: 1 };
  let rank = id - group.first;
  let total = group.count;
  for (let i = 0; i < ROUTES.length; i++) {
    if (group.routes[i] > 0) {
      if (rank === 0) return { route: ROUTES[i], index: 0, count: group.routes[i] };
      rank--;
      total--;
    }
  }
  for (let i = 0; i < ROUTES.length; i++) {
    const count = Math.max(0, group.routes[i] - 1);
    if (!count) continue;
    const before = Math.floor(rank * count / total);
    if (Math.floor((rank + 1) * count / total) > before) {
      return { route: ROUTES[i], index: before + 1, count: group.routes[i] };
    }
    rank -= before;
    total -= count;
  }
  return { route: ROUTES[0], index: 0, count: 1 };
}

function moveToward(person, x, y, distance) {
  const dx = x - person.x;
  const dy = y - person.y;
  const length = Math.hypot(dx, dy);
  const step = length ? Math.min(1, distance / length) : 1;
  person.x += dx * step;
  person.y += dy * step;
}

function newPerson(id, group) {
  const { route, index, count } = arrivalSlot(group, id);
  const origin = routeOrigin(route);
  const shown = Math.min(FLOOR_CAPACITY, count);
  const cols = Math.ceil(Math.sqrt(shown * 0.75));
  const rows = Math.ceil(shown / cols);
  const slot = index % shown;
  const pitch = Math.min(11, 52 / cols, 44 / rows);
  const person = {
    id, phase: 'queue', size: 4.2, facing: 0, shade: SHADES[id % SHADES.length],
    sourceX: origin.x + Math.floor(slot / rows) * pitch,
    sourceY: origin.y + (slot % rows - (rows - 1) / 2) * pitch,
    sourceSize: Math.min(4.2, pitch * 0.42),
    at: group?.at, hallY: Y + (id * 31 % 191 - 95),
  };
  person.x = person.sourceX;
  person.y = person.sourceY;
  return person;
}

function board(person, ride, radius) {
  const index = (person.id - ride.first) % FLOOR_CAPACITY;
  const seats = Math.min(FLOOR_CAPACITY, ride.count);
  // Each concentric row holds seats in proportion to its arc length.
  // This leaves similar clearance between neighbours at the hub and the rim.
  const inner = 0.32;
  const outer = 0.88;
  const annulus = outer ** 2 - inner ** 2;
  const rows = Math.max(1, Math.round(Math.sqrt(seats) * 0.86));
  const rowDepth = (outer - inner) / rows;
  const location = Math.sqrt(inner ** 2 + (index + 0.5) * annulus / seats);
  const ring = Math.min(rows - 1, Math.floor((location - inner) / rowDepth));
  const edge = inner + ring * rowDepth;
  const first = Math.ceil((edge ** 2 - inner ** 2) * seats / annulus - 0.5);
  const end = Math.ceil(((edge + rowDepth) ** 2 - inner ** 2) * seats / annulus - 0.5);
  const column = (index - first + 0.5) / (end - first);
  const row = (ring + 0.5) / rows;

  person.phase = 'door';
  person.start = ride.start;
  person.fromX = person.x;
  person.fromY = person.y;
  // The entrance is just behind the leading blade. Approach outside the
  // housing until the dot is aligned with the open mouth of its compartment.
  person.entryOffset = -0.12 - column * 0.26;
  person.entryRadius = (radius + 10) / Math.cos(person.entryOffset);
  person.mouthY = Y - person.entryRadius * Math.sin(person.entryOffset);
  person.mouthX = X - radius - 10;
  person.lead = Math.min(0.9, Math.hypot(person.x - person.mouthX, person.y - person.mouthY) / 185);
  person.track = edge + rowDepth * 0.5;
  person.seatOffset = -1.40 + column * 1.25;
  person.exitOffset = -0.34 + column * 0.35;
  person.exitClearance = 9 + row * 7;
  const arcSpacing = person.track * 1.25 / (end - first);
  person.seatSize = Math.min(4.2, 0.43 * radius * Math.min(rowDepth, arcSpacing));
}

function ridePosition(person, progress, radius) {
  if (progress < person.lead) {
    const t = Math.max(0, progress / person.lead);
    person.x = lerp(person.fromX, person.mouthX, t);
    person.y = lerp(person.fromY, person.mouthY, t);
    return;
  }

  const travel = progress - person.lead;
  const remaining = RIDE_ANGLE - progress;
  // These offsets are inside the same pair of vanes for the entire crossing.
  let offset = lerp(person.entryOffset - person.lead, person.seatOffset, Math.min(1, travel / 1.4));
  const exitBlend = clamp(1 - remaining / 0.85, 0, 1);
  offset = lerp(offset, person.exitOffset, exitBlend);
  const bearing = Math.PI + progress + offset;
  const track = radius * person.track;
  const entering = lerp(person.entryRadius, track, Math.min(1, travel / 0.65));
  const distance = lerp(entering, radius + person.exitClearance, exitBlend);
  person.x = X + distance * Math.cos(bearing);
  person.y = Y + distance * Math.sin(bearing);
}

export function createCrowd() {
  const people = [];
  let lastId = -1;
  let waitingCount = 0;
  let initial = true;

  function update(state, dt = 0) {
    const { approach, rides, clock } = state.journey;
    const radius = chamberRadius(state.tier);
    const rotation = state.turns * TURN;
    const target = Math.min(FLOOR_CAPACITY, state.waiting);
    const layout = queueLayout(target, radius);
    const size = Math.min(4.2, layout.pitch * 0.38);
    const nextInLine = rides.length ? rides.at(-1).first + rides.at(-1).count : state.admitted;
    const end = state.admitted + state.waiting;
    let changed = false;

    let retained = 0;
    waitingCount = 0;
    for (const person of people) {
      if (person.id < state.admitted && person.phase !== 'hall') {
        changed = true;
        if (person.phase !== 'door') continue;
        // Finish the same path at the right aperture, including the last
        // sub-frame of rotation, before the pedestrian walks into the hall.
        ridePosition(person, RIDE_ANGLE, radius);
        person.phase = 'hall';
      }
      if (person.phase === 'hall') {
        if (person.x >= 762) { changed = true; continue; }
      } else {
        waitingCount++;
      }
      people[retained++] = person;
    }
    people.length = retained;
    const hallOverflow = retained - waitingCount - HALL_CAPACITY;
    if (hallOverflow > 0) people.splice(0, hallOverflow);

    // Offscreen passengers already in a compartment remain offscreen.
    // A restored snapshot may include a real ride that started before loading.
    const first = Math.max(lastId + 1, initial ? state.admitted : nextInLine);
    for (let id = first; id < end && waitingCount < target; id++) {
      const person = newPerson(id, groupOf(id, approach));
      queuePlace(person, Math.max(0, id - nextInLine) % FLOOR_CAPACITY, layout);
      if (person.at === undefined) {
        person.x = initial ? person.targetX : 112;
        person.y = person.targetY;
      }
      people.push(person);
      lastId = id;
      waitingCount++;
      changed = true;
    }
    initial = false;

    let place = 0;
    for (const person of people) {
      const x = person.x;
      const y = person.y;
      const oldSize = person.size;
      if (person.phase === 'hall') {
        moveToward(person, 767, person.hallY, dt * 100);
      } else {
        const ride = person.phase === 'door' ? null : groupOf(person.id, rides);
        if (ride) board(person, ride, radius);
        if (person.phase === 'door') {
          ridePosition(person, clamp(rotation - person.start, 0, RIDE_ANGLE), radius);
          person.size = Math.min(size, person.seatSize);
        } else {
          person.size = size;
          queuePlace(person, place++, layout);
          if (person.at !== undefined && clock < person.at + APPROACH_SECONDS) {
            const walk = clamp((clock - person.at) / APPROACH_SECONDS, 0, 1);
            person.size = lerp(Math.min(size, person.sourceSize), size, walk);
            const targetX = lerp(person.sourceX, person.targetX, walk);
            const targetY = lerp(person.sourceY, person.targetY, walk);
            // Queue places may move forward as an earlier group boards.
            moveToward(person, targetX, targetY, dt === 0 ? Infinity : dt * 155);
          } else {
            moveToward(person, person.targetX, person.targetY, dt * 155);
          }
        }
      }
      if (person.x !== x || person.y !== y) {
        if (person.size > 2.5) person.facing = Math.atan2(person.y - y, person.x - x);
        changed = true;
      }
      if (person.size !== oldSize) changed = true;
    }
    return changed;
  }

  return { update, people, get waitingCount() { return waitingCount; } };
}
