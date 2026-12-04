const day = 86400000;
const interactions = new WeakMap();
const dateFormat = new Intl.DateTimeFormat('nb-NO', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const amountFormat = new Intl.NumberFormat('nb-NO', { style: 'currency', currency: 'NOK', maximumFractionDigits: 2, minimumFractionDigits: 0 });

export function balanceOnDate(points, date) {
  for (let i = points.length - 1; i >= 0; i--) {
    if (points[i][0] <= date) return points[i][1];
  }
  return points[0][1];
}

export function setChartInspection(canvas, plot) {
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
  let selectedDate;
  function hide() {
    selectedDate = undefined;
    guide.hidden = true;
    tip.hidden = true;
  }

  function show(date, keyboard = false) {
    if (!plot || plot.right <= plot.left || date === selectedDate) return;
    selectedDate = date;
    const offset = (date - plot.start) / Math.max(day, plot.end - plot.start);
    const position = plot.left + offset * (plot.right - plot.left);
    tip.setAttribute('aria-live', keyboard ? 'polite' : 'off');
    tip.textContent = dateFormat.format(date) + ' · ' + amountFormat.format(balanceOnDate(plot.points, date));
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
    const date = plot.start + Math.round(fraction * (plot.end - plot.start) / day) * day;
    show(Math.min(plot.end, date));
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
    const next = selectedDate === undefined ? plot.end : selectedDate + direction * day;
    show(Math.max(plot.start, Math.min(plot.end, next)), true);
  });

  hide();
  return {
    setPlot(next) {
      plot = next;
      hide();
    }
  };
}

export function drawChartDates(context, { start, end, left, right, baseline, format }) {
  for (const count of [5, 3, 2]) {
    const labels = Array.from({ length: count }, (_, index) => {
      const fraction = index / (count - 1);
      const text = format(Math.round(start + fraction * (end - start)));
      const width = context.measureText(text).width;
      const position = left + fraction * (right - left);
      const inset = index === 0 ? 0 : index === count - 1 ? width : width / 2;
      return { text, position, start: position - inset, end: position - inset + width };
    });
    if (count > 2 && labels.some((label, index) => index > 0 &&
      (label.text === labels[index - 1].text || label.start < labels[index - 1].end + 8))) continue;
    for (const [index, label] of labels.entries()) {
      context.textAlign = index === 0 ? 'left' : index === count - 1 ? 'right' : 'center';
      context.fillText(label.text, label.position, baseline);
    }
    return;
  }
}
