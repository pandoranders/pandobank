const currentVersion = Number(document.documentElement.dataset.appVersion);
const transactionSheet = document.getElementById('transaction-sheet');
let availableVersion = currentVersion;
let dismissedVersion = currentVersion;
let checking = false;
let lastCheck = -Infinity;

const prompt = document.createElement('dialog');
prompt.className = 'app-update';
prompt.setAttribute('aria-labelledby', 'app-update-title');
prompt.innerHTML = '<h2 id="app-update-title">Ny versjon tilgjengelig</h2><div class="app-update-actions"><button type="button">Senere</button><button type="button">Oppdater</button></div>';
document.body.append(prompt);

const [later, update] = prompt.querySelectorAll('button');
later.addEventListener('click', () => prompt.close());
prompt.addEventListener('close', () => {
  dismissedVersion = availableVersion;
});
update.addEventListener('click', () => {
  const next = new URL(location.href);
  next.searchParams.set('v', String(availableVersion));
  location.replace(next.href);
});

function showUpdate() {
  if (availableVersion > dismissedVersion && !document.hidden && !transactionSheet?.open && !prompt.open) {
    prompt.showModal();
  }
}

async function checkForUpdate() {
  if (document.hidden) return;
  showUpdate();
  if (location.protocol === 'file:' || checking || Date.now() - lastCheck < 15000) return;
  checking = true;
  lastCheck = Date.now();
  try {
    const url = new URL('app-version.json', location.href);
    url.searchParams.set('check', String(lastCheck));
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) return;
    const { version } = await response.json();
    if (Number.isSafeInteger(version) && version > availableVersion) {
      availableVersion = version;
      showUpdate();
    }
  } catch {
    // Try again when the app returns to the foreground.
  } finally {
    checking = false;
  }
}

window.addEventListener('pageshow', checkForUpdate);
document.addEventListener('visibilitychange', checkForUpdate);
transactionSheet?.addEventListener('close', showUpdate);
checkForUpdate();
