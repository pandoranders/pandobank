const page = new URL(location.href);
const token = page.hash.slice(1);
if (page.protocol === 'https:' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(token)) {
  const scope = new URL('./', page);
  const identity = new URL(page.pathname, page);
  const name = 'PandoBank – ' + document.getElementById('copy-link').textContent.trim();
  page.search = '';
  const manifest = {
    id: identity.href,
    name,
    short_name: name,
    start_url: page.href,
    scope: scope.href,
    display: 'standalone',
    lang: 'nb',
    theme_color: '#251733',
    background_color: '#251733',
    icons: [192, 512].map(size => ({
      src: new URL('icon-' + size + '.png', scope).href,
      type: 'image/png',
      sizes: size + 'x' + size,
      purpose: size === 512 ? 'any maskable' : 'any'
    }))
  };
  // The private fragment stays on the device and is retained in the app launch URL.
  const link = document.createElement('link');
  link.rel = 'manifest';
  link.href = URL.createObjectURL(new Blob([JSON.stringify(manifest)], { type: 'application/manifest+json' }));
  document.head.append(link);
  offerHomeScreenInstall(identity.pathname);
}

function offerHomeScreenInstall(pathname) {
  const installedKey = 'pandobank-home-screen:' + pathname;
  const standalone = window.matchMedia('(display-mode: standalone)');
  let dismissed = false;
  let alreadyAdded = false;
  try {
    alreadyAdded = localStorage.getItem(installedKey) === '1';
  } catch {
    // Display-mode detection still works when storage is unavailable.
  }
  if (alreadyAdded || standalone.matches || navigator.standalone === true) return;

  const main = document.querySelector('main');
  const tip = document.createElement('dialog');
  tip.className = 'app-update home-screen-tip';
  tip.setAttribute('aria-labelledby', 'home-screen-title');
  tip.innerHTML = '<h2 id="home-screen-title">Legg PandoBank på hjemskjermen</h2><p></p><div class="app-update-actions"><button type="button">Allerede lagt til</button><button type="button" class="app-update-primary">Lukk</button></div>';
  const instructions = tip.querySelector('p');
  instructions.innerHTML = '<strong>iPhone</strong><br>Åpne lenken i Safari. Trykk på <strong>Del-ikonet</strong> (firkanten med pil opp), bla ned og velg <strong>Legg til på Hjem-skjerm</strong> (Add to Home Screen). Trykk på <strong>Legg til</strong>.';
  if (/Android/i.test(navigator.userAgent)) {
    const android = document.createElement('p');
    android.innerHTML = '<strong>Android</strong><br>Åpne Chrome-menyen og velg <strong>Installer app</strong> eller <strong>Legg til på startskjermen</strong>.';
    instructions.after(android);
  }
  document.body.append(tip);

  const [alreadyInstalled, close] = tip.querySelectorAll('button');
  close.addEventListener('click', () => tip.close());
  tip.addEventListener('close', () => { dismissed = true; });

  function rememberInstallation() {
    alreadyAdded = true;
    try {
      localStorage.setItem(installedKey, '1');
    } catch {
      // The tip still stays dismissed for this visit.
    }
    if (tip.open) tip.close();
  }
  alreadyInstalled.addEventListener('click', rememberInstallation);
  window.addEventListener('appinstalled', rememberInstallation);

  function showTip(event) {
    if (event?.target === tip || alreadyAdded || dismissed || standalone.matches || navigator.standalone === true) return;
    if (!main.hidden && !document.hidden && !document.querySelector('dialog[open]')) {
      tip.showModal();
    }
  }

  new MutationObserver(() => showTip()).observe(main, { attributes: true, attributeFilter: ['hidden'] });
  document.addEventListener('visibilitychange', showTip);
  document.addEventListener('close', showTip, true);
  showTip();
}
