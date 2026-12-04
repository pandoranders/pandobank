const balance = document.getElementById('balance');
const debtRelief = document.getElementById('debt-relief');
let taps = 0;
let previousTap = -Infinity;
balance.addEventListener('click', () => {
  const now = performance.now();
  if (now - previousTap > 1000) taps = 0;
  previousTap = now;
  if (++taps === 3) {
    taps = 0;
    if (!document.querySelector('dialog[open]')) debtRelief.showModal();
  }
});
