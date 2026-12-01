(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const list = $('globalAccountsList');
  const status = $('globalAccountsStatus');
  const load = $('adminLoadAccounts');
  const reload = $('adminReloadAccounts');
  if (!list || !status || !load || !reload) return;

  function message(error) {
    const raw = error && error.message ? error.message : String(error || 'UNKNOWN_ERROR');
    if (/ADMIN_REQUIRED/i.test(raw)) return 'THIS SIGNED-IN ACCOUNT DOES NOT HAVE THE ADMIN ROLE IN SUPABASE.';
    if (/ONLINE ACCOUNT SERVICE IS NOT CONNECTED/i.test(raw)) return 'SUPABASE IS NOT CONNECTED YET. ADD THE PROJECT URL AND PUBLISHABLE KEY IN auth-config.js.';
    if (/SIGN IN WITH YOUR ONLINE ADMIN ACCOUNT/i.test(raw)) return 'SIGN IN WITH YOUR ONLINE ADMIN ACCOUNT FIRST.';
    if (/Failed to send a request|fetch/i.test(raw)) return 'COULD NOT REACH THE ADMIN SERVICE. DEPLOY THE admin-accounts EDGE FUNCTION.';
    return raw.toUpperCase();
  }

  async function call(action, userId) {
    if (typeof window.ironFrontCallAdminAccounts !== 'function') throw new Error('ACCOUNT SERVICE NOT READY.');
    return window.ironFrontCallAdminAccounts({ action, ...(userId ? { userId } : {}) });
  }

  function render(users) {
    list.replaceChildren();
    if (!users.length) {
      list.textContent = 'NO REGISTERED ACCOUNTS WERE RETURNED.';
      return;
    }
    users.forEach((user) => {
      const card = document.createElement('div');
      card.className = 'admin-tool';
      card.style.marginTop = '10px';
      const title = document.createElement('b');
      title.textContent = user.name || 'PLAYER';
      const details = document.createElement('p');
      details.className = 'muted';
      details.textContent = (user.email || 'NO EMAIL') + ' · CREATED: ' +
        (user.createdAt ? new Date(user.createdAt).toLocaleString() : 'UNKNOWN') +
        ' · LAST SIGN IN: ' + (user.lastSignInAt ? new Date(user.lastSignInAt).toLocaleString() : 'NEVER');
      const state = document.createElement('p');
      state.className = 'muted';
      state.textContent = user.bannedUntil ? 'STATUS: BANNED UNTIL ' + new Date(user.bannedUntil).toLocaleString() : 'STATUS: ACTIVE';
      const actions = document.createElement('div');
      actions.className = 'admin-power-controls';
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = user.bannedUntil ? 'UNBAN ACCOUNT' : 'BAN ACCOUNT';
      button.addEventListener('click', async () => {
        button.disabled = true;
        try {
          await call(user.bannedUntil ? 'unban' : 'ban', user.id);
          status.textContent = user.bannedUntil ? 'ACCOUNT UNBANNED.' : 'ACCOUNT BANNED.';
          await loadAccounts();
        } catch (error) {
          status.textContent = message(error);
          button.disabled = false;
        }
      });
      actions.append(button);
      card.append(title, details, state, actions);
      list.append(card);
    });
  }

  async function loadAccounts() {
    load.disabled = true;
    reload.disabled = true;
    status.textContent = 'LOADING REGISTERED ACCOUNTS…';
    list.textContent = '';
    try {
      const data = await call('list');
      const users = Array.isArray(data.users) ? data.users : [];
      render(users);
      status.textContent = users.length + ' REGISTERED ACCOUNT(S) FOUND.';
    } catch (error) {
      status.textContent = message(error);
      list.textContent = '';
    } finally {
      load.disabled = false;
      reload.disabled = false;
    }
  }

  load.addEventListener('click', loadAccounts);
  reload.addEventListener('click', loadAccounts);
})();