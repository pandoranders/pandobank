import { supabaseUrl, supabasePublishableKey } from './supabase-config.js';

const keyboardNavigationKeys = new Set(['Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown']);
document.addEventListener('keydown', event => {
  if (keyboardNavigationKeys.has(event.key) && !event.ctrlKey && !event.metaKey && !event.altKey) {
    document.documentElement.dataset.keyboard = '';
  }
}, true);
document.addEventListener('pointerdown', () => {
  delete document.documentElement.dataset.keyboard;
}, true);

const fields = 'id,child,date,note,amount,sequence';

async function connectBank(auth) {
  let timeout;
  try {
    const { createClient } = await Promise.race([
      import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.89.0/+esm'),
      new Promise((_, reject) => {
        timeout = setTimeout(() => reject(new Error('Supabase client timed out.')), 10000);
      })
    ]);
    return createClient(supabaseUrl, supabasePublishableKey, { auth });
  } finally {
    clearTimeout(timeout);
  }
}

export async function openSharedBank(account, render) {
  const status = document.getElementById('bank-status');
  if (location.protocol === 'file:') return;
  const shareToken = location.hash.slice(1);
  const missingLink = 'Åpne den personlige lenken du fikk til låneoversikten.';
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(shareToken)) {
    status.textContent = missingLink;
    return;
  }
  try {
    const client = await connectBank({ persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'pandobank-share' });
    const args = { share_token: shareToken, account_name: account };
    const { data: valid, error } = await client.rpc('pandobank_valid_share_link', args);
    if (error) throw error;
    if (!valid) {
      status.textContent = missingLink;
      return;
    }
    const adminClient = await getSharedPageAdmin();
    if (adminClient) {
      let adminRows;
      try {
        adminRows = await loadTransactions(adminClient, account);
      } catch {
        // Keep the shared view available if the admin query fails.
      }
      if (adminRows) {
        document.querySelector('main').hidden = false;
        render(adminRows, adminClient);
        status.textContent = '';
        return;
      }
    }
    const rows = [];
    let after = 0;
    while (true) {
      const { data, error: readError } = await client.rpc('pandobank_read_shared_transactions', { ...args, after_sequence: after });
      if (readError) throw readError;
      if (!data.length) break;
      rows.push(...data);
      after = data.at(-1).sequence;
    }
    const main = document.querySelector('main');
    main.hidden = false;
    render(sortTransactions(rows));
    status.textContent = '';
  } catch {
    document.querySelector('main').hidden = true;
    status.textContent = 'Kunne ikke åpne låneoversikten. Prøv igjen om litt.';
  }
}

async function getSharedPageAdmin() {
  try {
    const client = await connectBank({ detectSessionInUrl: false });
    const { data, error } = await client.auth.getSession();
    if (error || !data.session) return null;
    const { data: access, error: accessError } = await client.from('pandobank_access')
      .select('role').eq('user_id', data.session.user.id).maybeSingle();
    if (accessError || access?.role !== 'admin') return null;
    client.auth.onAuthStateChange(event => {
      if (event === 'SIGNED_OUT') window.location.reload();
    });
    return client;
  } catch {
    return null;
  }
}

export function sortTransactions(rows) {
  return rows.sort((a, b) =>
    (a.date ?? '').localeCompare(b.date ?? '') || a.sequence - b.sequence
  );
}

async function loadTransactions(client, account) {
  const rows = [];
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    let query = client.from('pandobank_transactions').select(fields)
      .order('date', { ascending: true, nullsFirst: true }).order('sequence')
      .range(offset, offset + pageSize - 1);
    if (account) query = query.eq('child', account);
    const { data, error } = await query;
    if (error) throw error;
    rows.push(...data);
    if (data.length < pageSize) return rows;
  }
}

export async function saveTransaction(client, id, item, isEdit, fixedChild = null) {
  const table = client.from('pandobank_transactions');
  let query = isEdit ? table.update(item).eq('id', id) : table.insert({ id, ...item });
  if (isEdit && fixedChild) query = query.eq('child', fixedChild);
  const { data, error } = await query.select(fields).single();
  if (!isEdit && error?.code === '23505') {
    const { data: existing } = await table.select(fields).eq('id', id).maybeSingle();
    if (existing && Object.entries(item).every(([key, value]) => existing[key] === value)) {
      return existing;
    }
  }
  if (error) throw error;
  return data;
}

export async function deleteTransaction(client, id, fixedChild = null) {
  let query = client.from('pandobank_transactions').delete().eq('id', id);
  if (fixedChild) query = query.eq('child', fixedChild);
  const { error } = await query.select('id').single();
  if (error) throw error;
}

export async function openBank(account, render) {
  const login = document.getElementById('bank-login');
  const status = document.getElementById('bank-status');
  const content = document.querySelector('main');
  const actions = document.querySelector('.admin-actions');
  const logout = document.getElementById('bank-logout');
  const submit = login.querySelector('button');
  let connection;
  let signInStarted = false;
  let sessionVersion = 0;
  delete login.dataset.starting;

  async function load(client, session) {
    if (!session) {
      status.textContent = '';
      return;
    }
    const version = sessionVersion;
    logout.hidden = false;
    status.textContent = 'Henter transaksjoner …';
    const { data: access, error } = await client.from('pandobank_access')
      .select('role,account').eq('user_id', session.user.id).maybeSingle();
    if (error) throw error;
    if (version !== sessionVersion) return;
    const permitted = access?.role === 'admin' || (account && access?.account === account);
    if (!permitted) {
      status.textContent = 'Denne brukeren har ikke tilgang til siden.';
      logout.hidden = false;
      return;
    }
    const transactions = await loadTransactions(client, account);
    if (version !== sessionVersion) return;
    content.hidden = false;
    if (actions) actions.hidden = false;
    login.hidden = true;
    logout.hidden = false;
    render(transactions, client);
    status.textContent = '';
  }

  function lockPage() {
    content.hidden = true;
    if (actions) actions.hidden = true;
    document.querySelector('dialog[open]')?.close();
  }

  function loadError() {
    lockPage();
    login.hidden = false;
    status.textContent = 'Kunne ikke hente PandoBank. Prøv igjen.';
  }

  if (!supabaseUrl || !supabasePublishableKey.startsWith('sb_publishable_')) {
    status.textContent = 'PandoBank er ikke koblet til databasen ennå.';
    return;
  }

  function getClient() {
    connection ??= connectBank({ detectSessionInUrl: false }).then(client => {
      client.auth.onAuthStateChange(event => {
        if (event === 'SIGNED_OUT') {
          sessionVersion++;
          lockPage();
          window.location.reload();
        }
      });
      return client;
    }).catch(error => {
      connection = undefined;
      throw error;
    });
    return connection;
  }

  login.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled) return;
    signInStarted = true;
    submit.disabled = true;
    status.textContent = 'Logger inn …';
    try {
      const client = await getClient();
      const { data, error } = await client.auth.signInWithPassword({
        email: login.elements.email.value.trim(),
        password: login.elements.password.value
      });
      if (error) {
        status.textContent = 'Kunne ikke logge inn. Sjekk e-post og passord.';
        return;
      }
      login.reset();
      await load(client, data.session);
    } catch {
      loadError();
    } finally {
      submit.disabled = false;
    }
  });

  logout.addEventListener('click', async () => {
    logout.disabled = true;
    try {
      const client = await getClient();
      const { error } = await client.auth.signOut({ scope: 'local' });
      if (error) throw error;
    } catch {
      status.textContent = 'Kunne ikke logge ut. Prøv igjen.';
      logout.disabled = false;
    }
  });

  status.textContent = '';
  submit.disabled = false;
  try {
    const client = await getClient();
    if (signInStarted) return;
    const { data, error } = await client.auth.getSession();
    if (signInStarted) return;
    if (error) throw error;
    await load(client, data.session);
  } catch {
    if (!signInStarted) loadError();
  }
}
