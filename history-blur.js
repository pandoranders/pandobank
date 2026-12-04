const historyList = document.getElementById('history');
const actions = document.querySelector('.child-actions, .admin-floating-actions');
let frame;

function updateBlur() {
  frame = undefined;
  const buttons = actions.getBoundingClientRect();
  const bottom = window.innerHeight;
  const depth = bottom - buttons.top;
  const rows = [...historyList.children];
  const amounts = rows.map(row => {
    if (!buttons.height || depth <= 0) return '';
    const { top, bottom: rowBottom } = row.getBoundingClientRect();
    if (rowBottom <= buttons.top || top >= bottom) return '';
    const progress = Math.min(1, Math.max(0, ((top + rowBottom) / 2 - buttons.top) / depth));
    return progress ? 'blur(' + (progress * 5).toFixed(1) + 'px)' : '';
  });

  rows.forEach((row, index) => {
    const amount = amounts[index];
    if (row.style.getPropertyValue('--history-row-blur') !== amount) {
      row.style.setProperty('--history-row-blur', amount);
    }
  });
}

function scheduleBlur() {
  if (frame === undefined) frame = requestAnimationFrame(updateBlur);
}

if (historyList && actions) {
  window.addEventListener('scroll', scheduleBlur, { passive: true });
  window.addEventListener('resize', scheduleBlur);
  window.addEventListener('pageshow', scheduleBlur);
  new MutationObserver(scheduleBlur).observe(historyList, { childList: true });
  if (window.ResizeObserver) {
    const observer = new ResizeObserver(scheduleBlur);
    observer.observe(actions);
    observer.observe(historyList);
  }
  scheduleBlur();
}
