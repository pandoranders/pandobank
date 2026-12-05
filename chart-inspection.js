import { formatChartAmount } from './chart-amounts.js';

const interactions = new WeakMap();
const dateFormat = new Intl.DateTimeFormat('nb-NO', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const axisDateFormat = new Intl.DateTimeFormat('nb-NO', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const axisYearFormat = new Intl.DateTimeFormat('nb-NO', { day: 'numeric', month: 'numeric', year: '2-digit', timeZone: 'UTC' });
const amountFormat = new Intl.NumberFormat('nb-NO', { style: 'currency', currency: 'NOK', maximumFractionDigits: 2, minimumFractionDigits: 0 });

function chartSeries(transactions, months, end) {
  const periodStart = new Date(end);
  periodStart.setUTCMonth(periodStart.getUTCMonth() - months);
  const start = months ? Number(periodStart) : -Infinity;
  let opening = 0;
  const points = [];
  for (const item of transactions) {
    const date = Date.parse(item.date);
    if (date > end) continue;
    if (date < start || (months && !Number.isFinite(date))) {
      opening += item.amount;
      continue;
    }
    points.push({ date, amount: item.amount });
  }
  let balance = opening;
  for (const point of points) {
    balance += point.amount;
    point.balance = balance;
  }
  return { opening, points, balance };
}

export function drawTransactionChart(chart, transactions, months, end) {
  const { opening, points, balance } = chartSeries(transactions, months, end);
  chart.setAttribute('aria-label', 'Saldo per transaksjon. Startsaldo ' + amountFormat.format(opening) +
    '. Sluttsaldo ' + amountFormat.format(balance) + '. Bruk piltastene for å se transaksjonene.');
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
  const right = width - 8;
  const top = 14;
  const bottom = height - 27;
  const x = index => left + (index + 1) / Math.max(1, points.length) * (right - left);
  const y = amount => bottom - (amount - floor) / (ceiling - floor) * (bottom - top);

  setChartInspection(chart, { points, top, bottom, left, right, x });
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
  drawTransactionDates(context, points, x, left, right, height - 4);
  const trace = () => {
    context.beginPath();
    context.moveTo(left, y(opening));
    let previous = opening;
    for (const [index, point] of points.entries()) {
      const position = x(index);
      context.lineTo(position, y(previous));
      context.lineTo(position, y(point.balance));
      previous = point.balance;
    }
    if (!points.length) context.lineTo(right, y(opening));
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

  context.beginPath();
  const markerSize = Math.min(3, (right - left) / Math.max(1, points.length) * 0.3);
  for (const [index, point] of points.entries()) {
    const position = x(index);
    context.moveTo(position + markerSize, y(point.balance));
    context.arc(position, y(point.balance), markerSize, 0, 2 * Math.PI);
  }
  context.fillStyle = '#ffad96';
  context.fill();
}

function drawTransactionDates(context, points, x, left, right, baseline) {
  const dated = points.flatMap((point, index) => Number.isFinite(point.date) ? [{ date: point.date, index }] : []);
  if (!dated.length) return;
  const first = new Date(dated[0].date);
  const last = new Date(dated.at(-1).date);
  const format = first.getUTCFullYear() === last.getUTCFullYear() ? axisDateFormat : axisYearFormat;
  for (const count of [5, 3, 2, 1]) {
    const size = Math.min(count, dated.length);
    const labels = Array.from({ length: size }, (_, index) => {
      const point = dated[size === 1 ? dated.length - 1 : Math.round(index * (dated.length - 1) / (size - 1))];
      const text = format.format(point.date);
      const width = context.measureText(text).width;
      const start = Math.max(left, Math.min(right - width, x(point.index) - width / 2));
      return { text, start, end: start + width };
    });
    if (labels.some((label, index) => index > 0 &&
      (label.text === labels[index - 1].text || label.start < labels[index - 1].end + 8))) continue;
    context.textAlign = 'left';
    for (const label of labels) context.fillText(label.text, label.start, baseline);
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
  const tip = document.createElement('output');
  tip.className = 'chart-inspection-tip';
  tip.setAttribute('aria-live', 'off');
  wrapper.append(guide, tip);

  let plot;
  let selectedIndex;
  function hide() {
    selectedIndex = undefined;
    guide.hidden = true;
    tip.hidden = true;
  }

  function show(index, keyboard = false) {
    if (!plot || plot.right <= plot.left || index === selectedIndex) return;
    const point = plot.points[index];
    if (!point) return;
    selectedIndex = index;
    const position = plot.x(index);
    const date = Number.isFinite(point.date) ? dateFormat.format(point.date) : 'Ukjent dato';
    const type = point.amount < 0 ? 'Tilbakebetaling' : 'Utlån';
    const sign = point.amount < 0 ? '−' : '+';
    tip.setAttribute('aria-live', keyboard ? 'polite' : 'off');
    tip.textContent = date + ' · ' + type + ' ' + sign + amountFormat.format(Math.abs(point.amount)) +
      ' · Saldo ' + amountFormat.format(point.balance);
    tip.hidden = false;
    const maxLeft = Math.max(0, canvas.clientWidth - tip.offsetWidth);
    tip.style.left = Math.min(maxLeft, Math.max(0, position - tip.offsetWidth / 2)) + 'px';
    guide.style.left = position + 'px';
    guide.style.top = plot.top + 'px';
    guide.style.height = (plot.bottom - plot.top) + 'px';
    guide.hidden = false;
  }

  function inspectPointer(event) {
    if (!plot || plot.right <= plot.left) return;
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width) return;
    const x = (event.clientX - bounds.left) * canvas.clientWidth / bounds.width;
    const fraction = Math.max(0, Math.min(1, (x - plot.left) / (plot.right - plot.left)));
    show(Math.max(0, Math.round(fraction * plot.points.length) - 1));
  }

  canvas.addEventListener('pointermove', event => {
    if (event.pointerType === 'mouse') inspectPointer(event);
  });
  canvas.addEventListener('pointerleave', event => {
    if (event.pointerType === 'mouse') hide();
  });
  canvas.addEventListener('click', inspectPointer);
  canvas.addEventListener('blur', hide);
  canvas.addEventListener('keydown', event => {
    if (!plot) return;
    if (event.key === 'Escape') {
      hide();
      return;
    }
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const direction = event.key === 'ArrowLeft' ? -1 : 1;
    const next = selectedIndex === undefined ? plot.points.length - 1 : selectedIndex + direction;
    show(Math.max(0, Math.min(plot.points.length - 1, next)), true);
  });

  hide();
  return {
    setPlot(next) {
      plot = next;
      hide();
    }
  };
}

