export const GOAL = 8_000_000_000;
export const OFFLINE_LIMIT = 4 * 60 * 60;

const FULL_TURN = Math.PI * 2;
const GATE_ANGLE = FULL_TURN / 4;
const MAX_SPEED = 8;
const MIN_SPEED = 0.015;
const QUEUE_BUFFER_SECONDS = 6;
const STARTING_QUEUE = 12;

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

export const TRANSPORT = [
  {
    id: 'walk-ins',
    name: 'Walk-ins',
    description: 'People arrive on foot.',
    levels: [
      { cost: 0, arrivalRate: 6 },
      { cost: 20, arrivalRate: 10 },
      { cost: 75, arrivalRate: 16 },
      { cost: 250, arrivalRate: 26 },
      { cost: 825, arrivalRate: 42 },
    ],
  },
  {
    id: 'buses',
    name: 'Buses',
    description: 'Shuttle in crowds from across town.',
    levels: [
      { cost: 90, arrivalRate: 174 },
      { cost: 400, arrivalRate: 320 },
      { cost: 1_300, arrivalRate: 575 },
      { cost: 4_000, arrivalRate: 900 },
      { cost: 12_500, arrivalRate: 1_400 },
    ],
  },
  {
    id: 'trains',
    name: 'Trains',
    description: 'Bring in commuters from across the country.',
    levels: [
      { cost: 22_000, arrivalRate: 11_820 },
      { cost: 120_000, arrivalRate: 24_500 },
      { cost: 390_000, arrivalRate: 47_000 },
      { cost: 1_200_000, arrivalRate: 88_000 },
      { cost: 3_800_000, arrivalRate: 150_000 },
    ],
  },
  {
    id: 'planes',
    name: 'Planes',
    description: 'Keep the entrance supplied from around the world.',
    levels: [
      { cost: 2_400_000, arrivalRate: 24_988_000 },
      { cost: 12_000_000, arrivalRate: 27_500_000 },
      { cost: 60_000_000, arrivalRate: 30_000_000 },
      { cost: 300_000_000, arrivalRate: 32_500_000 },
      { cost: 1_500_000_000, arrivalRate: 34_700_000 },
    ],
  },
].map((option) => ({
  ...option,
  ...option.levels[0],
  maxLevel: option.levels.length,
}));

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
  const previousTransport = Math.floor(finite(previous.transport, 0, TRANSPORT.length - 1));
  const transportLevels = {};
  let transport = 0;
  for (const [index, option] of TRANSPORT.entries()) {
    const minimum = index <= previousTransport ? 1 : 0;
    const savedLevel = previous.transportLevels?.[option.id] ?? minimum;
    const level = index > transport + 1 ? 0 : Math.floor(finite(savedLevel, minimum, option.maxLevel));
    transportLevels[option.id] = level;
    if (level > 0) transport = index;
  }
  const waiting = finite(previous.waiting ?? STARTING_QUEUE, 0, totalArrivalRate(transportLevels) * QUEUE_BUFFER_SECONDS);

  return {
    admitted,
    credits: Math.floor(finite(previous.credits, 0, GOAL * 11)),
    turns: finite(previous.turns, 0, Number.MAX_SAFE_INTEGER),
    angle: finite(previous.angle, 0, FULL_TURN) % FULL_TURN,
    speed: finished ? 0 : finite(previous.speed, 0, MAX_SPEED),
    upgrades,
    transport,
    transportLevels,
    waiting,
    finished,
    tier: tierFor(admitted),
    offlineAdmitted: 0,
  };
}

function compartmentCapacity(state) {
  return (2 + state.upgrades.chambers) * TIERS[state.tier].scale;
}

function totalArrivalRate(transportLevels) {
  let rate = 0;
  for (const { id, levels } of TRANSPORT) rate += levels[transportLevels[id] - 1]?.arrivalRate ?? 0;
  return rate;
}

export function getStats(state) {
  const { motor, bearings, fare } = state.upgrades;
  const capacity = compartmentCapacity(state);
  const arrivalRate = totalArrivalRate(state.transportLevels);
  const cruise = motor === 0 ? 0 : 0.82 + (motor - 1) * 0.3;

  return {
    capacity,
    motor: cruise,
    earnings: 1 + fare,
    arrivalRate,
    perSecond: state.finished ? 0 : Math.min(arrivalRate, capacity * Math.max(cruise, state.speed) / GATE_ANGLE),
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

export function getTransportRate(state, id, level = state.transportLevels[id]) {
  const option = TRANSPORT.find((item) => item.id === id);
  return option?.levels[level - 1]?.arrivalRate ?? 0;
}

export function getTransportCost(state, id) {
  const option = TRANSPORT.find((item) => item.id === id);
  return option?.levels[state.transportLevels[id]]?.cost ?? Infinity;
}

export function buyTransport(state, id) {
  const index = TRANSPORT.findIndex((item) => item.id === id);
  if (state.finished || index < 0 || index > state.transport + 1) return false;
  const cost = getTransportCost(state, id);
  if (state.credits < cost) return false;
  state.credits -= cost;
  state.transportLevels[id] += 1;
  state.transport = Math.max(state.transport, index);
  return true;
}

export function pushDoor(state, strength = 1) {
  const effort = finite(strength, 0, 3);
  if (state.finished || effort === 0) return false;
  const stats = getStats(state);
  state.speed = Math.min(MAX_SPEED, Math.max(state.speed, stats.motor) + effort * stats.push);
  return true;
}

function fillQueue(state, seconds, arrivalRate) {
  const room = arrivalRate * QUEUE_BUFFER_SECONDS;
  state.waiting = Math.min(room, state.waiting + arrivalRate * seconds);
}

function admitCompartment(state, earnings) {
  const waiting = Math.floor(state.waiting + 1e-8);
  const people = Math.min(GOAL - state.admitted, waiting, compartmentCapacity(state));
  state.waiting = Math.max(0, state.waiting - people);
  state.admitted += people;
  state.credits += earnings * people;
  if (TIERS[state.tier + 1]?.threshold <= state.admitted) {
    state.tier = tierFor(state.admitted);
  }
}

function handTravel(speed, drag, seconds) {
  return speed * -Math.expm1(-drag * seconds) / drag;
}

function sweepTime(distance, motor, handSpeed, drag, coastTime) {
  if (motor === 0) return -Math.log1p(-distance * drag / handSpeed) / drag;

  const coastTravel = handTravel(handSpeed, drag, coastTime);
  if (distance >= motor * coastTime + coastTravel) return (distance - coastTravel) / motor;

  // When the motor and the push overlap, find when the blade crossed the gate.
  let lower = distance / (motor + handSpeed);
  let upper = Math.min(coastTime, distance / motor);
  for (let i = 0; i < 24; i += 1) {
    const middle = (lower + upper) / 2;
    if (motor * middle + handTravel(handSpeed, drag, middle) < distance) lower = middle;
    else upper = middle;
  }
  return (lower + upper) / 2;
}

export function tick(state, seconds) {
  if (state.finished || !Number.isFinite(seconds) || seconds <= 0) return 0;
  const { motor, drag, earnings, arrivalRate } = getStats(state);
  const before = state.admitted;
  const handSpeed = Math.max(0, state.speed - motor);
  const coastTime = handSpeed > MIN_SPEED ? Math.log(handSpeed / MIN_SPEED) / drag : 0;
  const movement = motor * seconds + handTravel(handSpeed, drag, Math.min(seconds, coastTime));
  const startGate = Math.floor(state.angle / GATE_ANGLE);
  const endGate = Math.floor((state.angle + movement) / GATE_ANGLE);
  let previousSweepAt = 0;
  let travel = movement;

  for (let gate = startGate + 1; gate <= endGate; gate += 1) {
    const distance = gate * GATE_ANGLE - state.angle;
    const at = sweepTime(distance, motor, handSpeed, drag, coastTime);
    const sweepAt = Math.max(previousSweepAt, Math.min(seconds, at));
    fillQueue(state, sweepAt - previousSweepAt, arrivalRate);
    admitCompartment(state, earnings);
    previousSweepAt = sweepAt;
    if (state.admitted === GOAL) {
      state.finished = true;
      travel = distance;
      break;
    }
  }

  if (!state.finished) fillQueue(state, seconds - previousSweepAt, arrivalRate);
  state.angle = (state.angle + travel) % FULL_TURN;
  state.turns += travel / FULL_TURN;
  state.speed = state.finished ? 0 : motor + (seconds < coastTime ? handSpeed * Math.exp(-drag * seconds) : 0);
  return state.admitted - before;
}

export function advanceOffline(state, seconds) {
  if (state.finished) return 0;
  state.speed = getStats(state).motor;
  state.offlineAdmitted = tick(state, finite(seconds, 0, OFFLINE_LIMIT));
  return state.offlineAdmitted;
}
