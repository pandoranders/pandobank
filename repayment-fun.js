const reactionSlider = document.getElementById('pappa-slider');
const reaction = document.getElementById('pappa-reaction');
const previewAmount = new Intl.NumberFormat('nb-NO');
const reactions = [
  [1000, 'Pappa nevner dette i juleselskapet.'],
  [500, 'Synlig begeistring.'],
  [300, 'Et smil han prøver å skjule.'],
  [100, 'Et anerkjennende nikk.'],
  [0, 'Pappa avventer situasjonen.']
];

function showReaction() {
  const amount = Number(reactionSlider.value);
  const [, response] = reactions.find(([minimum]) => amount >= minimum);
  reaction.textContent = previewAmount.format(amount) + ' kr · ' + response;
  reactionSlider.setAttribute('aria-valuetext', reaction.textContent);
}
reactionSlider.addEventListener('input', showReaction);
showReaction();

const balance = document.getElementById('balance');
const debtRelief = document.getElementById('debt-relief');
let taps = 0;
let previousTap = -Infinity;
balance.addEventListener('click', () => {
  const now = performance.now();
  if (now - previousTap > 1000) taps = 0;
  previousTap = now;
  if (++taps === 5) {
    taps = 0;
    if (!document.querySelector('dialog[open]')) debtRelief.showModal();
  }
});
