const PAGE_SIZE = 400;
const number = new Intl.NumberFormat('en-US');

export function createQueueView() {
  const get = (id) => document.getElementById('queue-' + id);
  const total = get('waiting');
  const details = get('overflow');
  const beyond = get('beyond');
  const range = get('range');
  const dots = get('dots');
  const navigation = get('navigation');
  const input = get('page');
  const pages = get('pages');
  const previous = get('previous');
  const next = get('next');
  const back = get('back');
  let waiting = -1;
  let onFloor = 0;
  let page = 1;
  let pageCount = 0;
  let followBack = false;

  function renderPage(setInput = false) {
    if (!details.open || pageCount === 0) return;
    page = followBack ? pageCount : Math.min(page, pageCount);
    const first = onFloor + (page - 1) * PAGE_SIZE + 1;
    const last = Math.min(waiting, first + PAGE_SIZE - 1);
    const count = last - first + 1;
    range.textContent = count === 1 ? 'Position ' + number.format(first) :
      'Positions ' + number.format(first) + '–' + number.format(last);
    while (dots.childElementCount > count) dots.lastElementChild.remove();
    if (dots.childElementCount < count) {
      const added = document.createDocumentFragment();
      for (let i = dots.childElementCount; i < count; i++) added.append(document.createElement('span'));
      dots.append(added);
    }
    navigation.hidden = pageCount === 1;
    pages.textContent = number.format(pageCount);
    input.max = String(pageCount);
    if (setInput || document.activeElement !== input) input.value = String(page);
    previous.disabled = page === 1;
    next.disabled = page === pageCount;
    back.disabled = followBack;
  }

  function goTo(value, tail = false) {
    followBack = tail;
    if (Number.isFinite(value)) page = Math.max(1, Math.min(pageCount, Math.floor(value)));
    renderPage(true);
  }

  previous.addEventListener('click', () => goTo(page - 1));
  next.addEventListener('click', () => goTo(page + 1));
  back.addEventListener('click', () => goTo(pageCount, true));
  input.addEventListener('change', () => goTo(input.valueAsNumber));
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') goTo(input.valueAsNumber);
  });
  details.addEventListener('toggle', () => renderPage(true));

  function update(count, floorCapacity) {
    const front = Math.min(count, floorCapacity);
    if (waiting === count && onFloor === front) return;
    waiting = count;
    onFloor = front;
    total.textContent = number.format(waiting);
    const overflow = waiting - onFloor;
    pageCount = Math.ceil(overflow / PAGE_SIZE);
    details.hidden = overflow === 0;
    if (!overflow) {
      details.open = false;
      page = 1;
      followBack = false;
      return;
    }
    beyond.textContent = number.format(overflow);
    renderPage();
  }

  return { update };
}
