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
}
