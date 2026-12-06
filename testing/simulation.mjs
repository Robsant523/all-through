export const GOAL = 8_000_000_000;
export const OFFLINE_LIMIT = 4 * 60 * 60;

export const APPROACH_SECONDS = 2;
export const RIDE_ANGLE = Math.PI + 0.15;

const EPSILON = 1e-9;
const FULL_TURN = Math.PI * 2;
const GATE_ANGLE = FULL_TURN / 4;
const MAX_SPEED = 8;
const MIN_SPEED = 0.015;
const STARTING_QUEUE = 6;
const REBIRTH_UPGRADE_COSTS = [2, 3, 5, 8, 12];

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

export const REBIRTH_UPGRADES = [
  { id: 'capacity', name: 'Reinforced Chambers', description: 'Fit one extra person in each compartment before entrance scaling for every level.' },
  { id: 'flywheel', name: 'Balanced Flywheel', description: 'Each level adds 16% to hand push strength and gives the door 10% longer to coast.' },
  { id: 'drive', name: 'Motor Overdrive', description: 'Each level increases the installed motor’s cruising speed by 10%.' },
].map((upgrade) => ({ ...upgrade, maxLevel: REBIRTH_UPGRADE_COSTS.length }));

export const REBIRTH_CARDS = [
  { id: 'reinvestment', name: 'Reinvestment Plan', description: 'Get 5% of the credits spent on upgrades this run as starting credits for the next.' },
  { id: 'starter-motor', name: 'Starter Motor', description: 'Begin with Drive Motor level 1 and 15% more cruising speed for this run.' },
  { id: 'wide-lanes', name: 'Expanded Compartments', description: 'Fit 12% more people per compartment, rounded up, for this run.' },
  { id: 'processing-grant', name: 'Processing Grant', description: 'Earn one extra credit for every person admitted this run.' },
  { id: 'transfer-priority', name: 'Transfer Priority', description: 'All transport modes bring in 20% more arrivals this run.' },
  { id: 'polished-bearings', name: 'Polished Bearings', description: 'Hand pushes are 30% stronger and keep the door coasting 30% longer this run.' },
  { id: 'wholesale-parts', name: 'Wholesale Parts', description: 'Door and transport upgrades cost 15% fewer credits this run, rounded up.' },
];

function finite(value, min, max) {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;
}

function tierFor(admitted) {
  let tier = 0;
  while (TIERS[tier + 1]?.threshold <= admitted) tier += 1;
  return tier;
}

function applyPartsDiscount(cost, card) {
  return card === 'wholesale-parts' ? Math.ceil(cost * 0.85) : cost;
}

function doorUpgradePrice(upgrade, level, card) {
  return applyPartsDiscount(Math.ceil(upgrade.baseCost * upgrade.growth ** level), card);
}

function inferSpending(upgrades, transportLevels, card) {
  let spent = 0;
  for (const upgrade of UPGRADES) {
    const firstLevel = card === 'starter-motor' && upgrade.id === 'motor' ? 1 : 0;
    for (let level = firstLevel; level < upgrades[upgrade.id]; level += 1) {
      spent += doorUpgradePrice(upgrade, level, card);
    }
  }
  for (const { id, levels } of TRANSPORT) {
    for (let level = 0; level < transportLevels[id]; level += 1) {
      spent += applyPartsDiscount(levels[level].cost, card);
    }
  }
  return spent;
}

function restoreJourney(saved, admitted, waiting, rotation, newQueue) {
  const clock = finite(saved?.clock, 0, Number.MAX_SAFE_INTEGER);
  const journey = { clock, approach: [], rides: [] };
  if (!saved) {
    if (newQueue && waiting) journey.approach.push({ first: admitted, count: waiting, at: clock, routes: [waiting, 0, 0, 0] });
    return journey;
  }

  // Riders form a prefix of the waiting line. Approaching groups form its suffix.
  // Everyone between them is ready to board. Both lists have bounded lengths.
  let front = admitted;
  const end = admitted + waiting;
  if (Array.isArray(saved.rides) && saved.rides.length <= 4) {
    for (const ride of saved.rides) {
      if (!ride || ride.first !== front || !Number.isSafeInteger(ride.count) || ride.count <= 0 ||
          front + ride.count > end || !Number.isFinite(ride.start) || ride.start < 0 ||
          ride.start > rotation + EPSILON) break;
      // Older saves contain compartments boarded exactly at a quarter turn.
      const gate = ride.gate ?? ride.start;
      const exit = ride.exit ?? ride.start + RIDE_ANGLE;
      const capacity = ride.capacity ?? ride.count;
      if (!Number.isFinite(gate) || gate > ride.start + EPSILON ||
          ride.start > gate + GATE_ANGLE + EPSILON || !Number.isFinite(exit) ||
          exit < Math.max(rotation, ride.start + RIDE_ANGLE) - EPSILON ||
          exit > gate + GATE_ANGLE + RIDE_ANGLE + EPSILON ||
          !Number.isSafeInteger(capacity) || capacity < ride.count ||
          (journey.rides.length && gate <= journey.rides.at(-1).gate)) break;
      const entries = [];
      for (const entry of Array.isArray(ride.entries) ? ride.entries.slice(-4) : []) {
        if (entry && Number.isSafeInteger(entry.first) && entry.first >= front &&
            entry.first < front + ride.count && (!entries.length || entry.first > entries.at(-1).first) &&
            Number.isFinite(entry.at) && entry.at >= 0 && entry.at <= clock + EPSILON &&
            Number.isFinite(entry.rotation) && entry.rotation >= ride.start - EPSILON && entry.rotation <= rotation + EPSILON) {
          entries.push({ first: entry.first, at: entry.at, rotation: entry.rotation });
        }
      }
      journey.rides.push({ first: front, count: ride.count, start: ride.start, gate, capacity, exit, entries });
      front += ride.count;
    }
  }
  let tail = end;
  if (Array.isArray(saved.approach) && saved.approach.length <= 3) {
    for (let i = saved.approach.length - 1; i >= 0; i--) {
      const group = saved.approach[i];
      if (!group || !Number.isSafeInteger(group.count) || group.count <= 0 ||
          group.first !== tail - group.count || group.first < front || !Number.isFinite(group.at) ||
          group.at > clock + EPSILON || group.at < 0 || group.at + APPROACH_SECONDS <= clock + EPSILON ||
          (journey.approach.length && group.at >= journey.approach[0].at)) break;
      const validRoutes = Array.isArray(group.routes) && group.routes.length === TRANSPORT.length &&
        group.routes.every((n) => Number.isSafeInteger(n) && n >= 0) &&
        group.routes.reduce((sum, n) => sum + n, 0) === group.count;
      const routes = validRoutes ? [...group.routes] : [group.count, 0, 0, 0];
      journey.approach.unshift({ first: group.first, count: group.count, at: group.at, routes });
      tail = group.first;
    }
  }
  return journey;
}

export function createGame(save = {}) {
  const previous = save ?? {};
  const admitted = Math.floor(finite(previous.admitted, 0, GOAL));
  const finished = admitted === GOAL;
  const rebirthCount = Math.floor(finite(previous.rebirthCount, 0, Number.MAX_SAFE_INTEGER));
  const rebirthPoints = Math.floor(finite(previous.rebirthPoints, 0, Number.MAX_SAFE_INTEGER));
  const rebirthCard = rebirthCount > 0 && REBIRTH_CARDS.some(({ id }) => id === previous.rebirthCard)
    ? previous.rebirthCard : null;
  const rebirthUpgrades = Object.fromEntries(REBIRTH_UPGRADES.map(({ id, maxLevel }) => [
    id, Math.floor(finite(previous.rebirthUpgrades?.[id], 0, maxLevel)),
  ]));
  const upgrades = Object.fromEntries(UPGRADES.map(({ id, maxLevel }) => {
    const minimum = rebirthCard === 'starter-motor' && id === 'motor' ? 1 : 0;
    return [id, Math.floor(finite(previous.upgrades?.[id], minimum, maxLevel))];
  }));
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
  const savedQueue = finite(previous.waiting ?? STARTING_QUEUE, 0, GOAL - admitted);
  const waiting = Math.floor(savedQueue);
  // Older saves counted fractional arrivals in the queue between frames.
  const arrivalRemainder = finite(previous.arrivalRemainder ?? (savedQueue - waiting), 0, 1) % 1;
  const creditsSpent = Math.floor(finite(
    previous.creditsSpent ?? inferSpending(upgrades, transportLevels, rebirthCard),
    0, Number.MAX_SAFE_INTEGER,
  ));

  const turns = finite(previous.turns, 0, Number.MAX_SAFE_INTEGER);
  return {
    admitted,
    credits: Math.floor(finite(previous.credits, 0, Number.MAX_SAFE_INTEGER)),
    creditsSpent,
    turns,
    angle: finite(previous.angle, 0, FULL_TURN) % FULL_TURN,
    speed: finished ? 0 : finite(previous.speed, 0, MAX_SPEED),
    upgrades,
    transport,
    transportLevels,
    waiting,
    journey: restoreJourney(previous.journey, admitted, waiting, turns * FULL_TURN, previous.waiting == null),
    arrivalElapsed: finite(previous.arrivalElapsed, 0, 1) % 1,
    arrivalRemainder,
    finished,
    tier: tierFor(admitted),
    offlineAdmitted: 0,
    rebirthCount,
    rebirthPoints,
    rebirthUpgrades,
    rebirthCard,
  };
}

function compartmentCapacity(state) {
  const capacity = (2 + state.upgrades.chambers + state.rebirthUpgrades.capacity) * TIERS[state.tier].scale;
  return state.rebirthCard === 'wide-lanes' ? Math.ceil(capacity * 1.12) : capacity;
}

function totalArrivalRate(transportLevels, card) {
  let rate = 0;
  for (const { id, levels } of TRANSPORT) rate += levels[transportLevels[id] - 1]?.arrivalRate ?? 0;
  return card === 'transfer-priority' ? rate * 1.2 : rate;
}

export function getStats(state) {
  const { motor, bearings, fare } = state.upgrades;
  const { flywheel, drive } = state.rebirthUpgrades;
  const capacity = compartmentCapacity(state);
  const arrivalRate = totalArrivalRate(state.transportLevels, state.rebirthCard);
  const cruiseBonus = state.rebirthCard === 'starter-motor' ? 1.15 : 1;
  const handBonus = state.rebirthCard === 'polished-bearings' ? 1.3 : 1;
  const cruise = motor === 0 ? 0 : (0.82 + (motor - 1) * 0.3) * (1 + drive * 0.1) * cruiseBonus;

  return {
    capacity,
    motor: cruise,
    earnings: 1 + fare + Number(state.rebirthCard === 'processing-grant'),
    arrivalRate,
    perSecond: state.finished ? 0 : Math.min(arrivalRate, capacity * Math.max(cruise, state.speed) / GATE_ANGLE),
    push: (1.85 + bearings * 0.22) * (1 + flywheel * 0.16) * handBonus,
    drag: 0.84 / ((1 + bearings * 0.13) * (1 + flywheel * 0.1) * handBonus),
  };
}

export function getCost(state, id) {
  const upgrade = UPGRADES.find((item) => item.id === id);
  if (!upgrade || state.upgrades[id] >= upgrade.maxLevel) return Infinity;
  return doorUpgradePrice(upgrade, state.upgrades[id], state.rebirthCard);
}

export function buyUpgrade(state, id) {
  const upgrade = UPGRADES.find((item) => item.id === id);
  if (state.finished || !upgrade || state.admitted < upgrade.unlockAt) return false;
  const cost = getCost(state, id);
  if (state.credits < cost) return false;

  state.credits -= cost;
  state.creditsSpent += cost;
  state.upgrades[id] += 1;
  return true;
}

export function getTransportRate(state, id, level = state.transportLevels[id]) {
  const option = TRANSPORT.find((item) => item.id === id);
  const rate = option?.levels[level - 1]?.arrivalRate ?? 0;
  return state.rebirthCard === 'transfer-priority' ? rate * 1.2 : rate;
}

export function getTransportCost(state, id) {
  const option = TRANSPORT.find((item) => item.id === id);
  const cost = option?.levels[state.transportLevels[id]]?.cost ?? Infinity;
  return applyPartsDiscount(cost, state.rebirthCard);
}

export function buyTransport(state, id) {
  const index = TRANSPORT.findIndex((item) => item.id === id);
  if (state.finished || index < 0 || index > state.transport + 1) return false;
  const cost = getTransportCost(state, id);
  if (state.credits < cost) return false;
  state.credits -= cost;
  state.creditsSpent += cost;
  state.transportLevels[id] += 1;
  state.transport = Math.max(state.transport, index);
  return true;
}

export function getRebirthUpgradeCost(state, id) {
  return REBIRTH_UPGRADE_COSTS[state.rebirthUpgrades[id]] ?? Infinity;
}

export function buyRebirthUpgrade(state, id) {
  const cost = getRebirthUpgradeCost(state, id);
  if (state.rebirthPoints < cost) return false;
  state.rebirthPoints -= cost;
  state.rebirthUpgrades[id] += 1;
  return true;
}

export function getRebirthReward(state) {
  return Math.min(Number.MAX_SAFE_INTEGER, 5 + state.rebirthCount * 2);
}

export function getRebirthCards(state) {
  if (!state.finished) return [];
  const variations = REBIRTH_CARDS.length - 1;
  const first = state.rebirthCount % variations;
  const offset = 1 + Math.floor(state.rebirthCount / variations) % (variations - 1);
  const second = (first + offset) % variations;
  return [REBIRTH_CARDS[0], REBIRTH_CARDS[1 + first], REBIRTH_CARDS[1 + second]];
}

export function rebirth(state, cardId) {
  if (!getRebirthCards(state).some(({ id }) => id === cardId)) return false;

  Object.assign(state, createGame({
    rebirthCount: state.rebirthCount + 1,
    rebirthPoints: state.rebirthPoints + getRebirthReward(state),
    rebirthUpgrades: state.rebirthUpgrades,
    rebirthCard: cardId,
    credits: cardId === 'reinvestment' ? Math.floor(state.creditsSpent / 20) : 0,
    creditsSpent: 0,
  }));
  return true;
}

export function pushDoor(state, strength = 1) {
  const effort = finite(strength, 0, 3);
  if (state.finished || effort === 0) return false;
  const stats = getStats(state);
  state.speed = Math.min(MAX_SPEED, Math.max(state.speed, stats.motor) + effort * stats.push);
  return true;
}

function arrivalRoutes(state, count, at) {
  // Fractional route bonuses alternate between whole people across successive
  // batches. The last active route takes the balance from the shared arrival clock.
  const phase = Math.floor(at + EPSILON) % 10;
  let left = count;
  return TRANSPORT.map(({ id }, index) => {
    const tenths = Math.round(getTransportRate(state, id) * 10);
    const expected = Math.floor((phase + 1) * tenths / 10) - Math.floor(phase * tenths / 10);
    const actual = index === state.transport ? left : Math.min(left, expected);
    left -= actual;
    return actual;
  });
}

function addArrivals(state, batches, rate, at) {
  // All route rates, including Transfer Priority, are exact in tenths.
  const tenths = batches * Math.round(rate * 10);
  const fraction = state.arrivalRemainder + (tenths % 10) / 10;
  const extraPerson = Math.floor(fraction + 1e-10);
  state.arrivalRemainder = Math.max(0, fraction - extraPerson);
  const first = state.admitted + state.waiting;
  const count = Math.min(GOAL - first, Math.floor(tenths / 10) + extraPerson);
  if (count && at !== null) state.journey.approach.push({ first, count, at, routes: arrivalRoutes(state, count, at) });
  state.waiting += count;
}

function advanceQueue(state, seconds, rate) {
  const journey = state.journey;
  const firstAt = journey.clock + 1 - state.arrivalElapsed;
  const elapsed = state.arrivalElapsed + seconds;
  const batches = Math.floor(elapsed + EPSILON);
  journey.clock += seconds;
  state.arrivalElapsed = Math.max(0, elapsed - batches);
  while (journey.approach.length && journey.approach[0].at + APPROACH_SECONDS <= journey.clock + EPSILON) {
    journey.approach.shift();
  }
  // Even after hours away, only the most recent arrivals are still walking.
  const ready = Math.max(0, Math.min(batches, 1 + Math.floor(journey.clock - APPROACH_SECONDS - firstAt + EPSILON)));
  if (ready > 0) addArrivals(state, ready, rate, null);
  for (let batch = ready; batch < batches; batch++) {
    addArrivals(state, 1, rate, firstAt + batch);
  }
}

// The left opening always overlaps a compartment, even when the rotor is still.
// Only the compartment currently at the entrance can accept new arrivals.
function boardCompartment(state, gate, rotation) {
  const { rides, approach, clock } = state.journey;
  const last = rides.at(-1);
  let ride = last && Math.abs(last.gate - gate) < EPSILON ? last : null;
  const first = last ? last.first + last.count : state.admitted;
  const readyEnd = approach[0]?.first ?? state.admitted + state.waiting;
  const capacity = ride?.capacity ?? compartmentCapacity(state);
  const space = capacity - (ride?.count ?? 0);
  const count = Math.min(readyEnd - first, space);
  if (count <= 0) return space;
  if (!ride) {
    ride = { first, count: 0, start: rotation, gate, capacity, entries: [] };
    rides.push(ride);
  }
  ride.count += count;
  ride.exit = rotation + RIDE_ANGLE;
  // Settled riders use their seat positions. Only recent entries need a walking clock.
  ride.entries = ride.entries.filter(entry => entry.at > clock - 2);
  ride.entries.push({ first, at: clock, rotation });
  return space - count;
}

function finishRide(state, earnings) {
  const { count } = state.journey.rides.shift();
  state.waiting -= count;
  state.admitted += count;
  state.credits += earnings * count;
  if (TIERS[state.tier + 1]?.threshold <= state.admitted) state.tier = tierFor(state.admitted);
  state.finished = state.admitted === GOAL;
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
  const rotation = state.turns * FULL_TURN;
  // These gate distances are relative to this tick. ride.gate stays absolute
  // across angle wraps, and works with legacy saves that tracked turns separately.
  let nextGate = Math.floor((state.angle + EPSILON) / GATE_ANGLE) + 1;
  let time = 0;
  let travel = 0;

  while (true) {
    const gate = rotation + (nextGate - 1) * GATE_ANGLE - state.angle;
    const space = boardCompartment(state, gate, rotation + travel);
    if (time >= seconds) break;

    const gateDistance = nextGate * GATE_ANGLE - state.angle;
    const exitDistance = state.journey.rides.length ? state.journey.rides[0].exit - rotation : Infinity;
    const distance = Math.min(gateDistance, exitDistance);
    const crossing = movement > 0 && distance <= movement + EPSILON;
    const crossingTime = crossing
      ? Math.max(time, Math.min(seconds, sweepTime(Math.min(distance, movement), motor, handSpeed, drag, coastTime)))
      : Infinity;
    let readyTime = Infinity;
    if (space > 0) {
      const group = state.journey.approach[0];
      if (group) readyTime = time + (group.at + APPROACH_SECONDS - state.journey.clock);
      else if (state.admitted + state.waiting < GOAL) readyTime = time + 1 - state.arrivalElapsed + APPROACH_SECONDS;
    }
    const nextTime = Math.min(seconds, crossingTime, readyTime);
    advanceQueue(state, nextTime - time, arrivalRate);
    time = nextTime;
    if (crossingTime <= time) {
      travel = Math.max(travel, Math.min(distance, movement));
      if (exitDistance <= gateDistance) {
        finishRide(state, earnings);
        if (state.finished) break;
      }
      if (gateDistance <= exitDistance) nextGate++;
    } else {
      travel = motor * time + handTravel(handSpeed, drag, Math.min(time, coastTime));
    }
  }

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
