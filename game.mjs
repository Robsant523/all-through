import {
  GOAL, OFFLINE_LIMIT, REBIRTH_CARDS, REBIRTH_UPGRADES, TIERS, TRANSPORT, UPGRADES,
  advanceOffline, buyRebirthUpgrade, buyTransport, buyUpgrade, createGame,
  getCost, getRebirthCards, getRebirthReward, getRebirthUpgradeCost, getStats,
  getTransportCost, getTransportRate, pushDoor, rebirth, tick,
} from './simulation.mjs';
import { createDoorView } from './door-view.mjs';
import { createQueueView } from './queue-view.mjs';

const get = (id) => document.getElementById(id);
const canvas = get('door');
const pushButton = get('push');
const view = createDoorView(canvas);
const queueView = createQueueView();
const testing = new URL('.', import.meta.url).pathname.endsWith('/testing/');
const scenarioSelect = get('test-run');
const scenarios = {
  bus: { admitted: 180, transport: 1, credits: 500, upgrades: { motor: 2 } },
  train: { admitted: 11_000, transport: 2, credits: 60_000, upgrades: { motor: 3, chambers: 3 } },
  plane: { admitted: 500_000, transport: 3, credits: 3_000_000, upgrades: { motor: 6, chambers: 5 } },
};
const requestedRun = new URL(location.href).searchParams.get('run');
const scenario = testing && Object.hasOwn(scenarios, requestedRun) ? requestedRun : '';
const prefix = testing ? 'all-through-testing-' : 'all-through-';
const storageKey = prefix + (scenario ? scenario + '-' : '') + 'save-v1';
const motionKey = prefix + 'motion-v1';
if (testing) {
  get('testing-tools').hidden = false;
  scenarioSelect.value = scenario;
  scenarioSelect.addEventListener('change', () => {
    const url = new URL(location.href);
    if (scenarioSelect.value) url.searchParams.set('run', scenarioSelect.value);
    else url.searchParams.delete('run');
    location.assign(url);
  });
}
const motionSelect = get('motion');
const deviceMotion = matchMedia('(prefers-reduced-motion: reduce)');
let motionMode = readMotionMode();
let reducedMotion = prefersReducedMotion();
const whole = new Intl.NumberFormat('en-US');
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 });
const precise = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
const saved = readSave();
const state = createGame(saved?.game ?? scenarios[scenario]);
const offline = advanceOffline(state, (Date.now() - (saved?.savedAt ?? Date.now())) / 1000);
let hiddenAt = 0;
let lastFrame = 0;
let lastPaint = 0;
let lastSave = performance.now();
let lastPush = 0;
let raf = 0;
let hold = false;
let dirty = offline > 0;
let drag = null;
let notice = '';
let noticeUntil = 0;
let shownTier = state.tier;
let burstCount = 0;
let burstUntil = 0;
let burstWindow = 0;
let selectedCard = null;
let offeredFor = -1;

function readSave() {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey));
    return value && Number.isFinite(value.savedAt) ? value : null;
  } catch {
    return null;
  }
}

function readMotionMode() {
  try {
    const savedMode = localStorage.getItem(motionKey);
    return savedMode === 'reduced' || savedMode === 'full' ? savedMode : 'device';
  } catch {
    return 'device';
  }
}

function prefersReducedMotion() {
  return motionMode === 'reduced' || (motionMode === 'device' && deviceMotion.matches);
}

function drawFloor(dt = 0) {
  const visible = view.draw(state, dt, reducedMotion);
  queueView.update(state.waiting, visible);
}

function applyMotionMode() {
  motionSelect.value = motionMode;
  const next = prefersReducedMotion();
  if (next === reducedMotion) return;
  reducedMotion = next;
  burstCount = 0;
  burstUntil = 0;
  burstWindow = 0;
  renderInterface(performance.now());
  drawFloor();
}

function newerRebirthIsSaved() {
  return (readSave()?.game?.rebirthCount ?? 0) > state.rebirthCount;
}

function save() {
  lastSave = performance.now();
  dirty = false;
  if (newerRebirthIsSaved()) {
    updateText(get('save-status'), 'A newer run is saved. Reload to continue.');
    return;
  }
  try {
    const {
      admitted, credits, turns, angle, upgrades, transport, transportLevels, waiting, arrivalElapsed, arrivalRemainder, journey,
      rebirthCount, rebirthPoints, rebirthUpgrades, rebirthCard, creditsSpent,
    } = state;
    localStorage.setItem(storageKey, JSON.stringify({
      savedAt: Date.now(),
      game: {
        admitted, credits, turns, angle, upgrades, transport, transportLevels, waiting, arrivalElapsed, arrivalRemainder, journey,
        rebirthCount, rebirthPoints, rebirthUpgrades, rebirthCard, creditsSpent,
      },
    }));
    updateText(get('save-status'), 'Progress saved on this device');
  } catch {
    updateText(get('save-status'), 'Browser storage is unavailable');
  }
}

function updateText(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

function showNotice(text) {
  notice = text;
  noticeUntil = performance.now() + 6900;
}

function formatShort(number) {
  return number < 1000 ? whole.format(number) : compact.format(number);
}

function percentText(admitted) {
  if (admitted === 0) return '0%';
  const percent = admitted / GOAL * 100;
  if (percent < 0.01) return '<0.01%';
  return (Math.floor(percent * 100) / 100).toFixed(2).replace(/\.?0+$/, '') + '%';
}

const upgradeRows = UPGRADES.map((upgrade) => {
  const row = document.createElement('article');
  row.className = 'upgrade';
  const information = document.createElement('div');
  const name = document.createElement('h3');
  name.textContent = upgrade.name;
  const description = document.createElement('p');
  description.textContent = upgrade.description;
  const level = document.createElement('p');
  level.className = 'level';
  information.append(name, description, level);
  const button = document.createElement('button');
  button.type = 'button';
  button.id = 'buy-' + upgrade.id;
  button.addEventListener('click', () => {
    if (!buyUpgrade(state, upgrade.id)) return;
    showNotice(state.upgrades.motor === 1 && upgrade.id === 'motor'
      ? 'Motor installed. The door now turns on its own.'
      : upgrade.name + ' upgraded.');
    save();
    renderInterface(performance.now());
  });
  row.append(information, button);
  get('upgrades').append(row);
  return { button, level, upgrade };
});

const transportCards = TRANSPORT.map((option) => {
  const card = document.createElement('article');
  card.className = 'transport-option';
  const name = document.createElement('h3');
  name.textContent = option.name;
  const rate = document.createElement('p');
  rate.className = 'transport-card-rate';
  const level = document.createElement('p');
  level.className = 'transport-card-level';
  const description = document.createElement('p');
  description.textContent = option.description;
  const button = document.createElement('button');
  button.type = 'button';
  button.id = 'buy-' + option.id;
  button.addEventListener('click', () => {
    if (!buyTransport(state, option.id)) return;
    showNotice(option.name + ' upgraded to level ' + state.transportLevels[option.id] + '.');
    save();
    renderInterface(performance.now());
  });
  card.append(name, level, rate, description, button);
  get('transport-options').append(card);
  return { card, button, level, rate, option };
});

const rebirthRows = REBIRTH_UPGRADES.map((upgrade) => {
  const row = document.createElement('article');
  row.className = 'rebirth-upgrade';
  const details = document.createElement('div');
  const name = document.createElement('h3');
  name.textContent = upgrade.name;
  const description = document.createElement('p');
  description.textContent = upgrade.description;
  const level = document.createElement('p');
  level.className = 'level';
  details.append(name, description, level);
  const button = document.createElement('button');
  button.type = 'button';
  button.addEventListener('click', () => {
    if (newerRebirthIsSaved()) {
      updateText(get('rebirth-notice'), 'A newer run is saved. Reload to continue.');
      return;
    }
    if (!buyRebirthUpgrade(state, upgrade.id)) return;
    updateText(get('rebirth-notice'), upgrade.name + ' upgraded to level ' + state.rebirthUpgrades[upgrade.id] + '.');
    save();
    renderRebirth();
  });
  row.append(details, button);
  get('rebirth-upgrades').append(row);
  return { upgrade, level, button };
});

function makeRebirthCard(card) {
  const label = document.createElement('label');
  label.className = 'rebirth-card';
  const choice = document.createElement('input');
  choice.type = 'radio';
  choice.name = 'rebirth-card';
  choice.value = card.id;
  choice.addEventListener('change', () => {
    selectedCard = card.id;
    get('rebirth-start').disabled = false;
  });
  const details = document.createElement('span');
  const name = document.createElement('strong');
  name.className = 'rebirth-card-name';
  name.textContent = card.name;
  const description = document.createElement('span');
  description.className = 'rebirth-card-description';
  description.textContent = card.description;
  if (card.id === 'reinvestment') {
    description.textContent += ' This run returns ' + whole.format(Math.floor(state.creditsSpent / 20)) + ' credits.';
  }
  details.append(name, description);
  label.append(choice, details);
  return label;
}

function renderRebirth() {
  updateText(get('rebirth-points'), whole.format(state.rebirthPoints));
  const activeCard = REBIRTH_CARDS.find((card) => card.id === state.rebirthCard);
  get('rebirth-active').hidden = !activeCard;
  if (activeCard) {
    updateText(get('rebirth-active-name'), activeCard.name);
    updateText(get('rebirth-active-desc'), activeCard.id === 'reinvestment'
      ? 'You started this run with 5% of your previous run’s upgrade spending.'
      : activeCard.description);
  }
  for (const { upgrade, level, button } of rebirthRows) {
    const current = state.rebirthUpgrades[upgrade.id];
    const cost = getRebirthUpgradeCost(state, upgrade.id);
    const maxed = !Number.isFinite(cost);
    button.disabled = maxed || state.rebirthPoints < cost;
    updateText(level, 'Level ' + current + ' / ' + upgrade.maxLevel);
    updateText(button, maxed ? 'Max' : whole.format(cost) + ' pts');
    button.setAttribute('aria-label', maxed ? upgrade.name + ' fully upgraded' :
      'Upgrade ' + upgrade.name + ' to level ' + (current + 1) + ' for ' + whole.format(cost) + ' rebirth points');
  }
  get('rebirth-offers').hidden = !state.finished;
  if (state.finished && offeredFor !== state.rebirthCount) {
    offeredFor = state.rebirthCount;
    selectedCard = null;
    get('rebirth-cards').replaceChildren(...getRebirthCards(state).map(makeRebirthCard));
    updateText(get('rebirth-reward'), 'Earn ' + whole.format(getRebirthReward(state)) + ' rebirth points.');
    get('rebirth-start').disabled = true;
  }
}

function startRebirth() {
  if (newerRebirthIsSaved()) {
    updateText(get('rebirth-notice'), 'A newer run is saved. Reload to continue.');
    return;
  }
  if (!selectedCard || !rebirth(state, selectedCard)) return;
  selectedCard = null;
  shownTier = state.tier;
  lastFrame = 0;
  hold = false;
  drag = null;
  burstCount = 0;
  burstUntil = 0;
  burstWindow = 0;
  view.reset();
  const card = REBIRTH_CARDS.find((item) => item.id === state.rebirthCard);
  const started = 'Rebirth ' + state.rebirthCount + ' started with ' + card.name + '.';
  updateText(get('rebirth-notice'), started);
  showNotice(started);
  save();
  renderInterface(performance.now());
  drawFloor();
  pushButton.focus();
}

function renderInterface(now) {
  const stats = getStats(state);
  const tier = TIERS[state.tier];
  const next = TIERS[state.tier + 1];
  const moving = state.speed > 0 || stats.motor > 0;
  const condition = get('condition');
  updateText(get('total'), whole.format(state.admitted));
  get('progress').value = state.admitted;
  updateText(get('percent'), percentText(state.admitted));
  updateText(get('tier-number'), 'Entrance ' + (state.tier + 1) + ' / ' + TIERS.length);
  updateText(get('tier-name'), tier.name);
  updateText(condition, state.finished ? 'Complete' : stats.motor > 0 ? 'Motor running' : moving ? 'Turning' : 'Idle');
  condition.dataset.moving = String(moving && !state.finished);
  updateText(get('credits'), formatShort(state.credits));
  get('credits').title = whole.format(state.credits) + ' credits';
  updateText(get('rate'), stats.perSecond < 10 ? precise.format(stats.perSecond) : formatShort(Math.round(stats.perSecond)));
  const arrivals = state.waiting < GOAL - state.admitted ? stats.arrivalRate : 0;
  updateText(get('arrival-rate'), arrivals < 10 ? precise.format(arrivals) : formatShort(Math.round(arrivals)));
  updateText(get('capacity'), formatShort(stats.capacity) + ' per compartment');
  updateText(get('next-name'), state.finished ? 'All entrances complete' : next?.name ?? 'Final intake');
  updateText(get('next-detail'), state.finished ? 'All 8 billion people admitted.' :
    next ? 'Reach ' + whole.format(next.threshold) + ' people to expand.' :
      whole.format(GOAL - state.admitted) + ' people still waiting.');
  const defaultNotice = state.finished ? 'Intake complete.' : stats.motor > 0 ? tier.description :
    'Unlock the Drive Motor for ' + whole.format(getCost(state, 'motor')) + ' credits.';
  updateText(get('notice'), now < noticeUntil ? notice : defaultNotice);
  get('done').hidden = !state.finished;
  pushButton.disabled = state.finished;
  const aboard = state.journey.rides.reduce((sum, ride) => sum + ride.count, 0);
  updateText(get('controls-hint'), state.finished ? 'The door is closed. Everyone is inside.' :
    !moving && aboard ? whole.format(aboard) + ' aboard. Tap Push door or hold Space to carry them to the exit.' :
    reducedMotion ? 'The view is still. Tap, drag clockwise, or hold Space to push.' :
    'Tap, drag clockwise, or hold Space. Keep turning until the riders reach the exit.');

  for (const { button, level, upgrade } of upgradeRows) {
    const cost = getCost(state, upgrade.id);
    const locked = state.admitted < upgrade.unlockAt;
    const maxed = !Number.isFinite(cost);
    const label = 'Buy ' + upgrade.name + ' for ' + whole.format(cost) + ' credits';
    button.disabled = maxed || locked || state.finished || state.credits < cost;
    button.setAttribute('aria-label', maxed ? upgrade.name + ' fully upgraded' : locked
      ? upgrade.name + ' unlocks after admitting ' + whole.format(upgrade.unlockAt) + ' people' : label);
    button.title = maxed || locked ? '' : label;
    updateText(button, maxed ? 'Max' : locked ? 'Locked' : formatShort(cost));
    updateText(level, locked ? 'Unlocks at ' + whole.format(upgrade.unlockAt) + ' people' :
      'Level ' + state.upgrades[upgrade.id] + ' / ' + upgrade.maxLevel);
  }
  for (const [index, { card, button, level, rate, option }] of transportCards.entries()) {
    const current = state.transportLevels[option.id];
    const blocked = index > state.transport + 1;
    const maxed = current === option.maxLevel;
    const cost = getTransportCost(state, option.id);
    const currentRate = getTransportRate(state, option.id);
    const nextRate = getTransportRate(state, option.id, current + 1);
    const price = whole.format(cost) + ' credits';
    card.dataset.unlocked = String(current > 0);
    button.disabled = blocked || maxed || state.finished || state.credits < cost;
    updateText(level, 'Level ' + current + ' / ' + option.maxLevel);
    updateText(rate, current ? formatShort(currentRate) + ' arrivals/sec' :
      formatShort(nextRate) + ' arrivals/sec at level 1');
    updateText(button, maxed ? 'Max' : blocked ? 'Locked · ' + formatShort(cost) : formatShort(cost));
    const effect = ' adds ' + whole.format(nextRate - currentRate) + ' arrivals per second';
    const label = maxed ? option.name + ' fully upgraded' : blocked
      ? option.name + ' costs ' + price + ' and requires ' + TRANSPORT[index - 1].name
      : (current ? 'Upgrade ' + option.name + ' to level ' + (current + 1) : 'Unlock ' + option.name) +
        ' for ' + price + '. Purchase' + effect + '.';
    button.setAttribute('aria-label', label);
    button.title = label;
  }
  const burst = get('admit-burst');
  burst.hidden = reducedMotion || state.finished || burstCount === 0 || now > burstUntil;
  if (!burst.hidden) updateText(burst, '+' + formatShort(burstCount) + ' admitted');
  renderRebirth();
}

function shove(strength = 1) {
  if (!pushDoor(state, strength)) return;
  lastPush = performance.now();
}

function frame(now) {
  const dt = lastFrame ? Math.min((now - lastFrame) / 1000, OFFLINE_LIMIT) : 0;
  lastFrame = now;
  if (hold && now - lastPush >= 480) shove(0.7);
  const priorAngle = state.angle;
  const priorWaiting = state.waiting;
  const added = tick(state, dt);
  if (state.angle !== priorAngle || state.waiting !== priorWaiting || added) dirty = true;
  if (added && !reducedMotion) {
    if (now > burstWindow) {
      burstCount = 0;
      burstWindow = now + 850;
    }
    burstCount += added;
    burstUntil = now + 1250;
  }
  if (state.tier !== shownTier) {
    shownTier = state.tier;
    showNotice(TIERS[shownTier].name + ' opened. ' + TIERS[shownTier].description);
    save();
  }
  if (dirty && (now - lastSave >= 3500 || state.finished)) save();
  if (now - lastPaint >= (reducedMotion ? 400 : 100)) {
    renderInterface(now);
    lastPaint = now;
  }
  drawFloor(dt);
  raf = requestAnimationFrame(frame);
}

function pointAroundHub(event) {
  const bounds = canvas.getBoundingClientRect();
  const x = event.clientX - bounds.left - bounds.width / 2;
  const y = event.clientY - bounds.top - bounds.height / 2;
  return { angle: Math.atan2(y, x), radius: Math.hypot(x, y) };
}

pushButton.addEventListener('click', () => shove());
get('rebirth-open').addEventListener('click', () => get('rebirth-offers-title').focus());
get('rebirth-start').addEventListener('click', startRebirth);
document.addEventListener('keydown', (event) => {
  if (event.code !== 'Space' || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.target instanceof Element && event.target.closest('button, a, input, textarea, select, summary, [contenteditable]') && event.target !== pushButton) return;
  event.preventDefault();
  if (!event.repeat) {
    hold = true;
    shove();
  }
});
document.addEventListener('keyup', (event) => {
  if (event.code === 'Space') hold = false;
});
window.addEventListener('blur', () => { hold = false; });

canvas.addEventListener('pointerdown', (event) => {
  if (!event.isPrimary || event.button !== 0 || state.finished) return;
  const point = pointAroundHub(event);
  drag = { id: event.pointerId, point, moved: false, x: event.clientX, y: event.clientY };
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointermove', (event) => {
  if (event.pointerId !== drag?.id) return;
  const point = pointAroundHub(event);
  if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 6) drag.moved = true;
  if (point.radius >= 14 && drag.point.radius >= 14 && drag.moved) {
    const delta = point.angle - drag.point.angle;
    const rotation = Math.atan2(Math.sin(delta), Math.cos(delta));
    if (rotation > 0) shove(Math.min(1.25, rotation * 1.35));
  }
  drag.point = point;
});
canvas.addEventListener('pointerup', (event) => {
  if (event.pointerId !== drag?.id) return;
  if (!drag.moved) shove();
  drag = null;
});
for (const type of ['pointercancel', 'lostpointercapture']) {
  canvas.addEventListener(type, (event) => {
    if (event.pointerId === drag?.id) drag = null;
  });
}

function pause() {
  if (hiddenAt) return;
  hold = false;
  drag = null;
  hiddenAt = Date.now();
  cancelAnimationFrame(raf);
  save();
}

function resume() {
  if (!hiddenAt) return;
  const away = advanceOffline(state, (Date.now() - hiddenAt) / 1000);
  view.reset();
  hiddenAt = 0;
  lastFrame = 0;
  if (away) showNotice('The motor admitted ' + whole.format(away) + ' people while you were away.');
  save();
  renderInterface(performance.now());
  drawFloor();
  raf = requestAnimationFrame(frame);
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
  else resume();
});
window.addEventListener('pagehide', pause);
window.addEventListener('pageshow', () => {
  if (!document.hidden) resume();
});

if (offline) {
  showNotice('The motor admitted ' + whole.format(offline) + ' people while you were away.');
  save();
}
motionSelect.value = motionMode;
motionSelect.addEventListener('change', () => {
  motionMode = motionSelect.value;
  try {
    localStorage.setItem(motionKey, motionMode);
  } catch {
    // The preference still applies for this visit.
  }
  applyMotionMode();
});
deviceMotion.addEventListener('change', applyMotionMode);
window.addEventListener('storage', (event) => {
  if (event.key !== motionKey) return;
  motionMode = readMotionMode();
  applyMotionMode();
});
renderInterface(performance.now());
drawFloor();
if (document.hidden) pause();
else raf = requestAnimationFrame(frame);
