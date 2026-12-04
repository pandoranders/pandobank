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
    if (document.querySelector('dialog[open]')) return;
    const paidOff = balance.dataset.paidOff === 'true';
    document.getElementById('debt-relief-title').textContent = paidOff
      ? 'Søknad om gjeldsslette avslått.'
      : 'Søk om gjeldsslette';
    debtRelief.querySelector('p').textContent = paidOff
      ? 'Du har allerede betalt alt. Pappa er litt satt ut.'
      : 'Søknaden er mottatt og lagt i bunken pappa skal se på når han får tid.';
    debtRelief.showModal();
  }
});
