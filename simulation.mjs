export const GOAL = 8_000_000_000;
export const OFFLINE_LIMIT = 4 * 60 * 60;

const FULL_TURN = Math.PI * 2;
const GATE_ANGLE = FULL_TURN / 4;
const MAX_SPEED = 8;
const MIN_SPEED = 0.015;

export const TIERS = [
  { name: 'Corner Entrance', threshold: 0, scale: 1, description: 'A few people have already found the door.' },
  { name: 'District Concourse', threshold: 150, scale: 5, description: 'The queue extends past the block.' },
  { name: 'City Terminal', threshold: 10_000, scale: 72, description: 'Entire neighborhoods are heading this way.' },
  { name: 'National Exchange', threshold: 400_000, scale: 1_350, description: 'Arrivals now come from every major city.' },
  { name: 'Continental Junction', threshold: 10_000_000, scale: 24_000, description: 'There is no longer a visible end to the line.' },
  { name: 'World Passage', threshold: 300_000_000, scale: 160_000, description: 'Every region is feeding the same entrance.' },
  { name: 'Humanity Gate', threshold: 2_500_000_000, scale: 380_000, description: 'The last billions are on their way.' },
];

export const UPGRADES = [
  {
    id: 'chambers',
    name: 'Wider Compartments',
    description: 'Fit more people between each pair of blades.',
    baseCost: 12,
    growth: 3.8,
    maxLevel: 16,
    unlockAt: 0,
  },
  {
    id: 'motor',
    name: 'Drive Motor',
    description: 'Turns the door by itself. Each level raises its cruising speed.',
    baseCost: 36,
    growth: 5,
    maxLevel: 12,
    unlockAt: 0,
  },
  {
    id: 'bearings',
    name: 'Roller Bearings',
    description: 'Hand pushes turn the door harder and keep it spinning longer.',
    baseCost: 65,
    growth: 5.2,
    maxLevel: 10,
    unlockAt: 0,
  },
  {
    id: 'fare',
    name: 'Transit Ledger',
    description: 'Earn one additional credit for every person admitted.',
    baseCost: 230,
    growth: 6,
    maxLevel: 10,
    unlockAt: 150,
  },
];

function finite(value, min, max) {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;
}

function tierFor(admitted) {
  let tier = 0;
  while (TIERS[tier + 1]?.threshold <= admitted) tier += 1;
  return tier;
}

export function createGame(save = {}) {
  const previous = save ?? {};
  const admitted = Math.floor(finite(previous.admitted, 0, GOAL));
  const finished = admitted === GOAL;
  const upgrades = Object.fromEntries(UPGRADES.map(({ id, maxLevel }) => [
    id, Math.floor(finite(previous.upgrades?.[id], 0, maxLevel)),
  ]));

  return {
    admitted,
    credits: Math.floor(finite(previous.credits, 0, GOAL * 11)),
    turns: finite(previous.turns, 0, Number.MAX_SAFE_INTEGER),
    angle: finite(previous.angle, 0, FULL_TURN) % FULL_TURN,
    speed: finished ? 0 : finite(previous.speed, 0, MAX_SPEED),
    upgrades,
    finished,
    tier: tierFor(admitted),
    offlineAdmitted: 0,
  };
}

export function getStats(state) {
  const { chambers, motor, bearings, fare } = state.upgrades;
  const capacity = (2 + chambers) * TIERS[state.tier].scale;
  const cruise = motor === 0 ? 0 : 0.82 + (motor - 1) * 0.3;

  return {
    capacity,
    motor: cruise,
    earnings: 1 + fare,
    perSecond: state.finished ? 0 : capacity * Math.max(cruise, state.speed) / GATE_ANGLE,
    push: 1.85 + bearings * 0.22,
    drag: 0.84 / (1 + bearings * 0.13),
  };
}

export function getCost(state, id) {
  const upgrade = UPGRADES.find((item) => item.id === id);
  if (!upgrade || state.upgrades[id] >= upgrade.maxLevel) return Infinity;
  return Math.ceil(upgrade.baseCost * upgrade.growth ** state.upgrades[id]);
}

export function buyUpgrade(state, id) {
  const upgrade = UPGRADES.find((item) => item.id === id);
  if (state.finished || !upgrade || state.admitted < upgrade.unlockAt) return false;
  const cost = getCost(state, id);
  if (state.credits < cost) return false;

  state.credits -= cost;
  state.upgrades[id] += 1;
  return true;
}

export function pushDoor(state, strength = 1) {
  const effort = finite(strength, 0, 3);
  if (state.finished || effort === 0) return false;
  const stats = getStats(state);
  state.speed = Math.min(MAX_SPEED, Math.max(state.speed, stats.motor) + effort * stats.push);
  return true;
}

function admitPassages(state, passages, earnings) {
  let used = 0;
  while (passages > 0 && state.admitted < GOAL) {
    const { capacity } = getStats(state);
    const destination = TIERS[state.tier + 1]?.threshold ?? GOAL;
    const toDestination = Math.ceil((destination - state.admitted) / capacity);
    const steps = Math.min(passages, toDestination);
    const people = Math.min(GOAL - state.admitted, steps * capacity);

    state.admitted += people;
    state.credits += earnings * people;
    used += steps;
    passages -= steps;
    state.tier = tierFor(state.admitted);
  }

  return used;
}

export function tick(state, seconds) {
  if (state.finished || !Number.isFinite(seconds) || seconds <= 0) return 0;
  const { motor, drag, earnings } = getStats(state);
  const before = state.admitted;
  const handSpeed = Math.max(0, state.speed - motor);
  const coastTime = handSpeed > MIN_SPEED ? Math.log(handSpeed / MIN_SPEED) / drag : 0;
  const decay = Math.exp(-drag * Math.min(seconds, coastTime));
  const movement = motor * seconds + handSpeed * (1 - decay) / drag;
  const startGate = Math.floor(state.angle / GATE_ANGLE);
  const endGate = Math.floor((state.angle + movement) / GATE_ANGLE);
  const used = admitPassages(state, endGate - startGate, earnings);

  state.finished = state.admitted === GOAL;
  const travel = state.finished ? ((startGate + used) * GATE_ANGLE - state.angle) : movement;
  state.angle = (state.angle + travel) % FULL_TURN;
  state.turns += travel / FULL_TURN;
  state.speed = state.finished ? 0 : motor + (seconds < coastTime ? handSpeed * decay : 0);
  return state.admitted - before;
}

export function advanceOffline(state, seconds) {
  if (state.finished) return 0;
  state.speed = getStats(state).motor;
  state.offlineAdmitted = tick(state, finite(seconds, 0, OFFLINE_LIMIT));
  return state.offlineAdmitted;
}
