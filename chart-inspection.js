import { formatChartAmount } from './chart-amounts.js';

const day = 86400000;
const interactions = new WeakMap();
const dateFormat = new Intl.DateTimeFormat('nb-NO', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const axisDateFormat = new Intl.DateTimeFormat('nb-NO', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const axisYearFormat = new Intl.DateTimeFormat('nb-NO', { day: 'numeric', month: 'numeric', year: '2-digit', timeZone: 'UTC' });
const amountFormat = new Intl.NumberFormat('nb-NO', { style: 'currency', currency: 'NOK', maximumFractionDigits: 2, minimumFractionDigits: 0 });

function chartSeries(transactions, months, end) {
  const periodStart = new Date(end);
  periodStart.setUTCMonth(periodStart.getUTCMonth() - months);
  const firstDated = transactions.find(item => Number.isFinite(Date.parse(item.date)) && Date.parse(item.date) <= end);
  const start = months ? Number(periodStart) : Math.min(Date.parse(firstDated?.date) || end, end - day);
  const days = new Map();
  let opening = 0;
  for (const item of transactions) {
    const date = Date.parse(item.date);
    if (date > end) continue;
    if (!Number.isFinite(date) || date < start) {
      opening += item.amount;
      continue;
    }
    if (!days.has(date)) days.set(date, []);
    days.get(date).push(item.amount);
  }
  let balance = opening;
  const points = [...days].sort(([a], [b]) => a - b).map(([date, amounts]) => {
    balance += amounts.reduce((sum, amount) => sum + amount, 0);
    return { date, amounts, balance };
  });
  return { start, opening, points, days, balance };
}

function firstPointAfter(points, date) {
  let low = 0;
  let high = points.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (points[middle].date <= date) low = middle + 1;
    else high = middle;
  }
  return low;
}

function balanceAtDate(points, date, opening) {
  return points[firstPointAfter(points, date) - 1]?.balance ?? opening;
}

export function drawTransactionChart(chart, transactions, months, end) {
  const { start, opening, points, days, balance } = chartSeries(transactions, months, end);
  chart.setAttribute('aria-label', 'Saldo over tid. Startsaldo ' + amountFormat.format(opening) +
    '. Sluttsaldo ' + amountFormat.format(balance) + '. Bruk piltastene for å se saldo per dato.');
  const width = chart.clientWidth;
  const height = chart.clientHeight;
  const ratio = window.devicePixelRatio || 1;
  chart.width = width * ratio;
  chart.height = height * ratio;

  const context = chart.getContext('2d');
  context.scale(ratio, ratio);
  let min = opening;
  let max = opening;
  for (const point of points) {
    min = Math.min(min, point.balance);
    max = Math.max(max, point.balance);
  }
  const floor = Math.min(0, Math.floor(min / 2000) * 2000);
  const ceiling = Math.max(2000, Math.ceil(max / 2000) * 2000);
  const ticks = [floor, (floor + ceiling) / 2, ceiling];
  const labels = ticks.map(formatChartAmount);
  context.font = '12px "Geist Mono", monospace';
  const left = Math.ceil(Math.max(...labels.map(label => context.measureText(label).width))) + 8;
  const right = width - 18;
  const top = 14;
  const bottom = height - 27;
  const x = date => left + (date - start) / (end - start) * (right - left);
  const y = amount => bottom - (amount - floor) / (ceiling - floor) * (bottom - top);

  setChartInspection(chart, { start, end, opening, points, days, top, bottom, left, right, x, y });
  if (right <= left || bottom <= top) return;

  context.fillStyle = '#ddc9df';
  context.strokeStyle = '#efb8d32b';
  for (const [index, value] of ticks.entries()) {
    context.textAlign = 'right';
    context.fillText(labels[index], left - 8, y(value) + 4);
    context.beginPath();
    context.moveTo(left, y(value));
    context.lineTo(right, y(value));
    context.stroke();
  }

  context.font = '12px Geist, system-ui';
  drawChartDates(context, { start, end, x, left, right, baseline: height - 4 });
  const trace = () => {
    context.beginPath();
    context.moveTo(left, y(opening));
    let previous = opening;
    for (const point of points) {
      const position = x(point.date);
      context.lineTo(position, y(previous));
      context.lineTo(position, y(point.balance));
      previous = point.balance;
    }
    context.lineTo(right, y(previous));
  };

  trace();
  context.lineTo(right, bottom);
  context.lineTo(left, bottom);
  const fill = context.createLinearGradient(0, top, 0, bottom);
  fill.addColorStop(0, '#dc887e45');
  fill.addColorStop(1, '#dc887e04');
  context.fillStyle = fill;
  context.fill();
  trace();
  context.strokeStyle = '#ffad96';
  context.lineWidth = 2.5;
  context.lineJoin = 'round';
  context.stroke();

}

function drawChartDates(context, { start, end, x, left, right, baseline }) {
  const format = new Date(start).getUTCFullYear() === new Date(end).getUTCFullYear() ? axisDateFormat : axisYearFormat;
  for (const count of [5, 3, 2, 1]) {
    const labels = Array.from({ length: count }, (_, index) => {
      const fraction = count === 1 ? 1 : index / (count - 1);
      const date = start + Math.round(fraction * (end - start) / day) * day;
      const text = format.format(date);
      const width = context.measureText(text).width;
      const position = Math.max(left, Math.min(right - width, x(date) - width / 2));
      return { text, position, end: position + width };
    });
    if (labels.some((label, index) => index > 0 &&
      (label.text === labels[index - 1].text || label.position < labels[index - 1].end + 8))) continue;
    context.textAlign = 'left';
    for (const label of labels) context.fillText(label.text, label.position, baseline);
    return;
  }
}

function setChartInspection(canvas, plot) {
  let interaction = interactions.get(canvas);
  if (!interaction) {
    interaction = createInspection(canvas);
    interactions.set(canvas, interaction);
  }
  interaction.setPlot(plot);
}

function createInspection(canvas) {
  const wrapper = canvas.parentElement;
  const guide = document.createElement('span');
  guide.className = 'chart-inspection-guide';
  guide.setAttribute('aria-hidden', 'true');
  const tip = document.createElement('div');
  tip.className = 'chart-inspection-tip';
  tip.innerHTML = `<output class="chart-inspection-details" aria-live="off"></output>
    <div class="chart-inspection-navigation">
      <button type="button" aria-label="Forrige transaksjonsdato">‹</button>
      <button type="button" aria-label="Neste transaksjonsdato">›</button>
    </div>`;
  const details = tip.querySelector('output');
  const navigation = tip.querySelector('.chart-inspection-navigation');
  const [previous, next] = navigation.querySelectorAll('button');
  const marker = document.createElement('span');
  marker.className = 'chart-inspection-marker';
  guide.append(marker);
  wrapper.append(guide, tip);

  let plot;
  let selectedDate;
  let pinned = false;
  function hide() {
    selectedDate = undefined;
    pinned = false;
    guide.hidden = true;
    tip.hidden = true;
  }

  function show(date, keyboard = false) {
    if (!plot || plot.right <= plot.left || plot.bottom <= plot.top || date === selectedDate) return;
    selectedDate = date;
    const position = plot.x(date);
    const balance = balanceAtDate(plot.points, date, plot.opening);
    const y = plot.y(balance);
    const lines = [dateFormat.format(date) + ' · Saldo ' + amountFormat.format(balance)];
    for (const amount of plot.days.get(date) ?? []) {
      const type = amount < 0 ? 'Tilbakebetaling −' : 'Utlån +';
      lines.push(type + amountFormat.format(Math.abs(amount)));
    }
    details.setAttribute('aria-live', keyboard ? 'polite' : 'off');
    details.textContent = lines.join('\n');
    const nextIndex = firstPointAfter(plot.points, date);
    const previousIndex = nextIndex - (plot.days.has(date) ? 2 : 1);
    navigation.hidden = !plot.points.length;
    previous.setAttribute('aria-disabled', String(previousIndex < 0));
    next.setAttribute('aria-disabled', String(nextIndex >= plot.points.length));
    tip.hidden = false;
    const maxLeft = Math.max(0, canvas.clientWidth - tip.offsetWidth);
    tip.style.left = Math.min(maxLeft, Math.max(0, position - tip.offsetWidth / 2)) + 'px';
    const top = y > tip.offsetHeight + 10 ? y - tip.offsetHeight - 10 : y + 10;
    tip.style.top = Math.max(0, Math.min(canvas.clientHeight - tip.offsetHeight, top)) + 'px';
    guide.style.left = position + 'px';
    guide.style.top = plot.top + 'px';
    guide.style.height = (plot.bottom - plot.top) + 'px';
    marker.style.top = (y - plot.top) + 'px';
    guide.hidden = false;
  }

  function inspectPointer(event) {
    if (!plot || plot.right <= plot.left) return;
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width) return;
    const x = (event.clientX - bounds.left) * canvas.clientWidth / bounds.width;
    const fraction = Math.max(0, Math.min(1, (x - plot.left) / (plot.right - plot.left)));
    const date = plot.start + fraction * (plot.end - plot.start);
    const nextIndex = firstPointAfter(plot.points, date);
    const before = plot.points[nextIndex - 1];
    const after = plot.points[nextIndex];
    const nearest = !after || (before && date - before.date <= after.date - date) ? before : after;
    const roundedDate = Math.min(plot.end, plot.start + Math.round((date - plot.start) / day) * day);
    show(nearest && Math.abs(plot.x(nearest.date) - x) <= 16 ? nearest.date : roundedDate);
  }

  function moveToActivity(direction) {
    if (!plot) return;
    if (selectedDate === undefined) {
      show(plot.points.at(-1)?.date ?? plot.end, true);
      return;
    }
    const after = firstPointAfter(plot.points, selectedDate);
    const index = direction > 0 ? after : after - (plot.days.has(selectedDate) ? 2 : 1);
    if (plot.points[index]) show(plot.points[index].date, true);
    else if (!plot.points.length) show(Math.max(plot.start, Math.min(plot.end, selectedDate + direction * day)), true);
  }

  previous.addEventListener('click', () => { pinned = true; moveToActivity(-1); });
  next.addEventListener('click', () => { pinned = true; moveToActivity(1); });
  canvas.addEventListener('pointermove', event => {
    if (event.pointerType === 'mouse' && !pinned) inspectPointer(event);
  });
  wrapper.addEventListener('pointerleave', event => {
    if (event.pointerType === 'mouse' && !pinned && !tip.contains(document.activeElement)) hide();
  });
  canvas.addEventListener('click', event => { pinned = true; inspectPointer(event); });
  document.addEventListener('pointerdown', event => {
    if (!tip.hidden && !wrapper.contains(event.target)) hide();
  });
  wrapper.addEventListener('focusout', event => {
    if (!wrapper.contains(event.relatedTarget) && !pinned) hide();
  });
  wrapper.addEventListener('keydown', event => {
    if (!plot || (event.target !== canvas && !tip.contains(event.target))) return;
    if (event.key === 'Escape') {
      if (tip.contains(event.target)) canvas.focus();
      hide();
      return;
    }
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    moveToActivity(event.key === 'ArrowLeft' ? -1 : 1);
  });

  hide();
  return {
    setPlot(next) {
      plot = next;
      hide();
    }
  };
}

