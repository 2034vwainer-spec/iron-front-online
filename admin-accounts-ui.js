(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const list = $('globalAccountsList');
  const status = $('globalAccountsStatus');
  const load = $('adminLoadAccounts');
  const reload = $('adminReloadAccounts');
  const PROFILE_DIRECTORY_KEY = 'ironfront-profile-accounts-v1';

  function readProfiles() {
    try {
      const value = JSON.parse(localStorage.getItem(PROFILE_DIRECTORY_KEY) || '[]');
      return Array.isArray(value) ? value : [];
    } catch (error) {
      return [];
    }
  }

  // Recover older profile records from the different local storage formats
  // used by earlier IRON FRONT versions.
  function collectSavedProfiles() {
    const records = readProfiles().slice();
    const seen = new Set(records.map(item => String(item.id || '').toLowerCase()));
    const add = (raw, key) => {
      if (!raw || typeof raw !== 'object') return;
      const name = String(raw.name || raw.player_name || raw.username ||
        (raw.user_metadata && raw.user_metadata.player_name) || '').trim().slice(0, 20);
      if (!name || raw.email) return; // email/password accounts are rendered separately
      const id = String(raw.id || raw.user_id || ('legacy-' + name.toLowerCase().replace(/[^a-z0-9]/g, '-') + '-' + key));
      const signature = id.toLowerCase();
      if (seen.has(signature)) return;
      seen.add(signature);
      records.push({
        id,
        name,
        avatar: String(raw.avatar || '👤'),
        createdAt: raw.createdAt || raw.created_at || null,
        type: 'SAVED PLAYER PROFILE'
      });
    };

    try {
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i) || '';
        if (!/iron.?front/i.test(key)) continue;
        const rawValue = localStorage.getItem(key);
        if (!rawValue) continue;
        let parsed;
        try { parsed = JSON.parse(rawValue); }
        catch (error) {
          if (/offline-player/i.test(key)) {
            const name = rawValue.trim().slice(0, 20);
            if (name && !records.some(item => item.name.toLowerCase() === name.toLowerCase())) {
              const id = 'legacy-guest-' + name.toLowerCase().replace(/[^a-z0-9]/g, '-');
              if (!seen.has(id)) {
                seen.add(id);
                records.push({ id, name, avatar: '👤', createdAt: null, type: 'GUEST PROFILE' });
              }
            }
          }
          continue;
        }
        if (Array.isArray(parsed)) parsed.forEach(item => add(item, key));
        else if (parsed && typeof parsed === 'object') {
          if (parsed.name || parsed.player_name || parsed.username ||
              (parsed.user_metadata && parsed.user_metadata.player_name)) add(parsed, key);
          else if (/offline-player/i.test(key) && typeof parsed.name === 'string') add(parsed, key);
        }
      }
    } catch (error) {}
    return records;
  }

  function writeProfiles(profiles) {
    try { localStorage.setItem(PROFILE_DIRECTORY_KEY, JSON.stringify(profiles)); } catch (error) {}
  }

  function registerProfile(profile) {
    if (!profile || !String(profile.name || '').trim()) return null;
    const profiles = collectSavedProfiles();
    const id = String(profile.id || ('profile-' + Date.now().toString(36) + Math.random().toString(36).slice(2)));
    const record = {
      id,
      name: String(profile.name).trim().slice(0, 20),
      avatar: String(profile.avatar || '🪖'),
      createdAt: profile.createdAt || new Date().toISOString(),
      type: 'PLAYER PROFILE'
    };
    const index = profiles.findIndex(item => String(item.id) === id);
    if (index >= 0) profiles[index] = { ...profiles[index], ...record };
    else profiles.push(record);
    writeProfiles(profiles);
    if (typeof window.ironFrontRefreshAccounts === 'function') window.ironFrontRefreshAccounts();
    return id;
  }

  // Expose a small local directory hook for the profile creation form in index.html.
  window.ironFrontRegisterLocalProfile = registerProfile;

  // Migrate the one profile that older versions kept, so it is not lost from this list.
  try {
    const saved = JSON.parse(localStorage.getItem('ironfront-local-profile-v1') || 'null');
    if (saved && saved.name) {
      const id = saved.id || ('legacy-profile-' + String(saved.name).toLowerCase().replace(/[^a-z0-9]/g, '-'));
      registerProfile({ ...saved, id, createdAt: saved.createdAt || null });
    }
  } catch (error) {}

  // Show the current saved guest nickname too, clearly marked as a guest and not a login account.
  try {
    const guestName = localStorage.getItem('ironfront-offline-player-v1');
    if (guestName) {
      const profiles = readProfiles();
      const id = 'guest-' + String(guestName).toLowerCase().replace(/[^a-z0-9]/g, '-');
      if (!profiles.some(item => String(item.id) === id)) {
        profiles.push({ id, name: String(guestName).slice(0, 20), avatar: '👤', createdAt: null, type: 'GUEST PROFILE' });
        writeProfiles(profiles);
      }
    }
  } catch (error) {}

  function message(error) {
    const raw = error && error.message ? error.message : String(error || 'UNKNOWN_ERROR');
    if (/ADMIN_REQUIRED/i.test(raw)) return 'ADMIN ROLE MISSING: SIGN IN WITH THE AUTHORIZED ONLINE ADMIN ACCOUNT. THE LOCAL PANEL PASSWORD DOES NOT GRANT BAN PERMISSIONS.';
    if (/AUTH_REQUIRED/i.test(raw)) return 'SIGN IN WITH THE ONLINE ADMIN ACCOUNT FIRST. THE LOCAL PANEL PASSWORD ALONE CANNOT BAN ACCOUNTS.';
    if (/INVALID_SESSION/i.test(raw)) return 'ONLINE SESSION EXPIRED OR INVALID. SIGN OUT, SIGN IN AGAIN, AND RELOAD THE ADMIN PANEL.';
    if (/SERVER_NOT_CONFIGURED/i.test(raw)) return 'THE SERVER IS MISSING ITS PRIVATE SUPABASE ADMIN CONFIGURATION.';
    if (/CANNOT_BAN_SELF/i.test(raw)) return 'YOU CANNOT BAN THE ADMIN ACCOUNT THAT IS CURRENTLY SIGNED IN.';
    if (/INVALID_BAN_DURATION/i.test(raw)) return 'CHOOSE ONE OF THE AVAILABLE BAN DURATIONS.';
    if (/ACCOUNT_ACTION_NOT_CONFIRMED|BAN_NOT_CONFIRMED|UNBAN_NOT_CONFIRMED/i.test(raw)) return 'THE SERVER DID NOT CONFIRM THE BAN STATUS. RELOAD THE ACCOUNT LIST AND CHECK AGAIN.';
    if (/ACCOUNT_ACTION_FAILED/i.test(raw)) return 'SUPABASE REJECTED THE ACCOUNT BAN ACTION: ' + raw.replace(/^ACCOUNT_ACTION_FAILED:?\s*/i, '').toUpperCase();
    if (/ONLINE ACCOUNT SERVICE IS NOT CONNECTED/i.test(raw)) return 'SUPABASE IS NOT CONNECTED. ONLINE ACCOUNTS FROM OTHER DEVICES CANNOT BE LOADED.';
    if (/SIGN IN WITH YOUR ONLINE ADMIN ACCOUNT/i.test(raw)) return 'SIGN IN WITH YOUR ONLINE ADMIN ACCOUNT FIRST.';
    if (/Failed to send a request|fetch/i.test(raw)) return 'COULD NOT REACH THE ADMIN SERVICE. CHECK THE NETWORK AND THE admin-accounts EDGE FUNCTION.';
    return raw.toUpperCase();
  }

  async function call(action, userId, banDuration) {
    if (typeof window.ironFrontCallAdminAccounts !== 'function') throw new Error('ACCOUNT SERVICE NOT READY.');
    return window.ironFrontCallAdminAccounts({
      action,
      ...(userId ? { userId } : {}),
      ...(banDuration ? { banDuration } : {})
    });
  }

  function addText(parent, tag, className, value) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.textContent = value;
    parent.append(node);
    return node;
  }

  function renderLocalAccounts() {
    const localList = $('localAccountsList');
    const localStatus = $('localAccountsStatus');
    const select = $('localAccountBanSelect');
    if (!localList || !localStatus || !select) return;

    localList.replaceChildren();
    const api = window.ironFrontLocalAccountAdmin;
    const authAccounts = api && typeof api.listAccounts === 'function' ? api.listAccounts() : [];
    const profiles = collectSavedProfiles();
    writeProfiles(profiles);
    const previous = select.value;

    select.replaceChildren();
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = authAccounts.length ? 'SELECT AN EMAIL/PASSWORD ACCOUNT' : 'NO EMAIL/PASSWORD ACCOUNTS FOUND';
    select.append(placeholder);
    authAccounts.forEach((account) => {
      const option = document.createElement('option');
      option.value = account.id;
      option.textContent = (account.name || 'PLAYER') + ' — ' + (account.email || 'NO EMAIL') +
        (account.banned ? ' [BANNED]' : '');
      select.append(option);
    });
    if (authAccounts.some(account => account.id === previous)) select.value = previous;
    select.disabled = !authAccounts.length;

    localStatus.textContent = authAccounts.length + ' EMAIL/PASSWORD ACCOUNT(S) + ' +
      profiles.length + ' LOCAL PROFILE/GUEST RECORD(S) FOUND IN THIS BROWSER. THIS LIST DOES NOT INCLUDE OTHER DEVICES.';

    if (!authAccounts.length && !profiles.length) {
      localList.textContent = 'NO SAVED IRON FRONT ACCOUNTS OR PROFILES WERE FOUND IN THIS BROWSER.';
      return;
    }

    authAccounts.forEach((account) => {
      const card = document.createElement('div');
      card.className = 'admin-tool';
      card.style.marginTop = '10px';
      addText(card, 'b', '', (account.name || 'PLAYER') + ' — EMAIL/PASSWORD ACCOUNT');
      addText(card, 'p', 'muted', (account.email || 'NO EMAIL') + ' · CREATED: ' +
        (account.createdAt ? new Date(account.createdAt).toLocaleString() : 'DATE NOT SAVED'));
      addText(card, 'p', 'muted', account.banned ? 'STATUS: BANNED ON THIS DEVICE' : 'STATUS: ACTIVE ON THIS DEVICE');
      const actions = document.createElement('div');
      actions.className = 'admin-power-controls';
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = account.banned ? 'UNBAN ACCOUNT' : 'BAN ACCOUNT';
      button.addEventListener('click', () => {
        if (!api) return;
        const result = account.banned ? api.unbanAccount(account.id) : api.banAccount(account.id);
        $('localAccountsStatus').textContent = result.ok
          ? (account.banned ? 'ACCOUNT UNBANNED ON THIS DEVICE.' : 'ACCOUNT BANNED ON THIS DEVICE.')
          : (result.message || 'ACCOUNT ACTION FAILED.');
        renderLocalAccounts();
      });
      actions.append(button);
      card.append(actions);
      localList.append(card);
    });

    profiles.forEach((profile) => {
      const card = document.createElement('div');
      card.className = 'admin-tool';
      card.style.marginTop = '10px';
      addText(card, 'b', '', (profile.name || 'PLAYER') + ' — ' + (profile.type || 'LOCAL PROFILE'));
      addText(card, 'p', 'muted', 'CREATED: ' +
        (profile.createdAt ? new Date(profile.createdAt).toLocaleString() : 'DATE NOT SAVED') +
        (profile.avatar ? ' · AVATAR: ' + profile.avatar : ''));
      const profileApi = window.ironFrontLocalAccountAdmin;
      const profileBanned = !!(profileApi && typeof profileApi.isProfileBanned === 'function' && profileApi.isProfileBanned(profile.name));
      addText(card, 'p', 'muted', profileBanned
        ? 'STATUS: PROFILE BANNED ON THIS DEVICE'
        : 'STATUS: LOCAL PROFILE — NOT A CENTRAL ONLINE ACCOUNT');
      const profileActions = document.createElement('div');
      profileActions.className = 'admin-power-controls';
      const profileButton = document.createElement('button');
      profileButton.type = 'button';
      profileButton.textContent = profileBanned ? 'UNBAN PROFILE' : 'BAN PROFILE';
      profileButton.disabled = !profileApi || typeof profileApi.banProfile !== 'function';
      profileButton.addEventListener('click', () => {
        if (!profileApi) return;
        const result = profileBanned
          ? profileApi.unbanProfile(profile.name)
          : profileApi.banProfile(profile.name);
        renderLocalAccounts();
        localStatus.textContent = result.ok
          ? (profileBanned ? 'PROFILE UNBANNED ON THIS DEVICE.' : 'PROFILE BANNED ON THIS DEVICE.')
          : (result.message || 'PROFILE ACTION FAILED.');
      });
      profileActions.append(profileButton);
      card.append(profileActions);
      localList.append(card);
    });
  }

  window.ironFrontRefreshAccounts = renderLocalAccounts;

  async function loadAccounts() {
    load.disabled = true;
    reload.disabled = true;
    renderLocalAccounts();
    status.textContent = 'CHECKING ONLINE ACCOUNT SERVICE…';
    list.replaceChildren();
    try {
      // Import this browser's older saved accounts before asking the server for
      // the complete central directory. Other players' browsers sync on their login.
      let migrationNote = '';
      if (typeof window.ironFrontSyncLegacyAccounts === 'function') {
        try {
          const migration = await window.ironFrontSyncLegacyAccounts();
          if (migration && migration.imported) {
            migrationNote = ' ' + migration.imported + ' OLD BROWSER RECORD(S) JUST IMPORTED.';
          }
        } catch (migrationError) {
          migrationNote = ' LEGACY SYNC FAILED: ' + message(migrationError);
        }
      }
      const data = await call('list');
      const users = Array.isArray(data.users) ? data.users : [];
      renderOnline(users);
      const onlineCount = Number(data.onlineAccounts ?? users.filter(user => !user.accountType || user.accountType === 'ONLINE ACCOUNT').length);
      const legacyCount = Number(data.importedLegacyAccounts ?? (users.length - onlineCount));
      status.textContent = users.length + ' TOTAL PLAYER RECORD(S): ' +
        onlineCount + ' CENTRAL ONLINE ACCOUNT(S) + ' + legacyCount + ' IMPORTED LEGACY ACCOUNT/PROFILE(S).' + migrationNote;
    } catch (error) {
      const raw = error && error.message ? error.message : String(error || '');
      status.textContent = message(error) + ' THE LOCAL LIST ABOVE IS STILL AVAILABLE.';
      if (/ADMIN_REQUIRED/i.test(raw)) {
        list.textContent = 'GLOBAL ACCOUNT LIST LOCKED: THE ONLINE FROST ACCOUNT MUST HAVE THE SERVER ADMIN ROLE. THE LOCAL PANEL PASSWORD ONLY OPENS LOCAL GAME TOOLS.';
      } else if (/AUTH_REQUIRED/i.test(raw)) {
        list.textContent = 'GLOBAL ACCOUNT LIST LOCKED: SIGN IN TO THE GAME WITH THE ONLINE FROST ADMIN ACCOUNT, THEN RELOAD THIS LIST.';
      } else {
        list.textContent = 'ONLINE ACCOUNT LIST COULD NOT LOAD. CHECK THE ERROR ABOVE; LOCAL BROWSER ACCOUNTS ARE SHOWN SEPARATELY.';
      }
    } finally {
      load.disabled = false;
      reload.disabled = false;
    }
  }

  function renderOnline(users) {
    list.replaceChildren();
    if (!users.length) {
      list.textContent = 'NO PLAYER ACCOUNTS HAVE BEEN REGISTERED OR IMPORTED YET. OLD BROWSER-SAVED ACCOUNTS APPEAR AFTER THAT PLAYER OPENS THE GAME AND SIGNS IN FROM THE BROWSER WHERE THE OLD ACCOUNT WAS SAVED.';
      return;
    }
    users.forEach((user) => {
      const card = document.createElement('div');
      card.className = 'admin-tool';
      card.style.marginTop = '10px';
      addText(card, 'b', '', (user.name || 'PLAYER') + ' — ' + (user.accountType || 'ONLINE ACCOUNT'));
      addText(card, 'p', 'muted', 'CREATED: ' +
        (user.createdAt ? new Date(user.createdAt).toLocaleString() : 'UNKNOWN') +
        ' · LAST SIGN IN: ' + (user.lastSignInAt ? new Date(user.lastSignInAt).toLocaleString() : 'NEVER'));
      const isCurrentAdmin = !!(window.ironFrontAuthUser && window.ironFrontAuthUser.id === user.id);
      addText(card, 'p', 'muted', isCurrentAdmin
        ? 'STATUS: YOUR ADMIN ACCOUNT — SELF-BAN DISABLED'
        : user.bannedUntil
          ? 'STATUS: BANNED UNTIL ' + new Date(user.bannedUntil).toLocaleString()
          : 'STATUS: ACTIVE');
      const actions = document.createElement('div');
      actions.className = 'admin-power-controls';

      const durationLabel = document.createElement('label');
      durationLabel.textContent = 'BAN DURATION';
      durationLabel.style.color = 'var(--gold)';
      durationLabel.style.fontSize = '10px';
      durationLabel.style.letterSpacing = '1px';

      const duration = document.createElement('select');
      duration.id = 'ban-duration-' + user.id;
      duration.setAttribute('aria-label', 'Ban duration for ' + (user.name || 'player'));
      duration.style.minWidth = '150px';
      duration.style.width = '100%';
      duration.style.padding = '10px';
      durationLabel.htmlFor = duration.id;
      [
        ['1h', '1 HOUR'],
        ['1d', '1 DAY'],
        ['7d', '7 DAYS'],
        ['30d', '30 DAYS'],
        ['permanent', 'PERMANENT']
      ].forEach(([value, label]) => {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = label;
        duration.append(option);
      });
      duration.value = '1d';
      duration.disabled = !!user.bannedUntil || isCurrentAdmin;

      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = isCurrentAdmin
        ? 'YOUR ADMIN ACCOUNT'
        : user.bannedUntil ? 'UNBAN ACCOUNT' : 'BAN ACCOUNT';
      button.disabled = isCurrentAdmin;
      button.style.width = '100%';
      button.addEventListener('click', async () => {
        button.disabled = true;
        duration.disabled = true;
        try {
          if (user.bannedUntil) {
            await call('unban', user.id);
            status.textContent = 'ACCOUNT UNBANNED.';
          } else {
            await call('ban', user.id, duration.value);
            const selectedLabel = duration.options[duration.selectedIndex].textContent;
            status.textContent = 'ACCOUNT BANNED FOR ' + selectedLabel + '.';
          }
          await loadAccounts();
        } catch (error) {
          status.textContent = message(error);
          button.disabled = false;
          duration.disabled = !!user.bannedUntil || isCurrentAdmin;
        }
      });
      actions.append(durationLabel, duration, button);
      card.append(actions);
      list.append(card);
    });
  }

  async function runBulkAccountAction(action) {
    const lock = action === 'lock_all';
    const confirmText = lock
      ? 'LOCK ALL REGISTERED ACCOUNTS? The current administrator account will stay unlocked.'
      : 'UNLOCK ALL REGISTERED ACCOUNTS?';
    if (!window.confirm(confirmText)) return;

    const lockButton = $('adminLockAllAccounts');
    const unlockButton = $('adminUnlockAllAccounts');
    const bulkStatus = $('adminBulkAccountStatus');
    if (lockButton) lockButton.disabled = true;
    if (unlockButton) unlockButton.disabled = true;
    if (bulkStatus) bulkStatus.textContent = lock
      ? 'LOCKING ACCOUNTS…'
      : 'UNLOCKING ACCOUNTS…';

    const parts = [];
    try {
      const localApi = window.ironFrontLocalAccountAdmin;
      const localMethod = lock ? 'lockAllAccounts' : 'unlockAllAccounts';
      if (localApi && typeof localApi[localMethod] === 'function') {
        const result = localApi[localMethod]();
        if (result && result.ok) {
          parts.push(lock
            ? (result.lockedAccounts ?? result.locked) + ' local email account(s) locked; ' +
              (result.lockedProfiles || 0) + ' offline profile(s) locked; ' +
              result.skipped + ' current admin identity/identities skipped. LOCKS APPLY ON THIS DEVICE.'
            : (result.unlockedAccounts ?? result.unlocked) + ' local email account lock(s) removed; ' +
              (result.unlockedProfiles || 0) + ' offline profile lock(s) removed.');
        } else {
          parts.push('LOCAL: ' + (result && result.message ? result.message : 'ACTION FAILED.'));
        }
      } else {
        parts.push('LOCAL: ACCOUNT SERVICE NOT READY.');
      }
    } catch (error) {
      parts.push('LOCAL: ' + message(error));
    }

    try {
      const data = await call(action);
      if (data && data.ok) {
        parts.push('ONLINE: ' + data.updated + ' account(s) updated; ' +
          data.skipped + ' administrator account(s) skipped; ' + data.failed + ' failed.');
      } else {
        parts.push('ONLINE: ' + (data && data.failed
          ? data.failed + ' account(s) could not be updated.'
          : 'THE SERVER DID NOT CONFIRM THE ACTION.'));
      }
    } catch (error) {
      parts.push('ONLINE: ' + message(error));
    }

    renderLocalAccounts();
    await loadAccounts();
    if (bulkStatus) bulkStatus.textContent = parts.join(' ');
    if (lockButton) lockButton.disabled = false;
    if (unlockButton) unlockButton.disabled = false;
  }

  const lockAllButton = $('adminLockAllAccounts');
  const unlockAllButton = $('adminUnlockAllAccounts');
  if (lockAllButton) lockAllButton.addEventListener('click', () => runBulkAccountAction('lock_all'));
  if (unlockAllButton) unlockAllButton.addEventListener('click', () => runBulkAccountAction('unlock_all'));

  const localBanButton = $('adminBanLocalAccount');
  const localUnbanButton = $('adminUnbanLocalAccount');
  const localSelect = $('localAccountBanSelect');
  if (localBanButton) localBanButton.addEventListener('click', () => {
    if (localSelect && localSelect.value) {
      const account = (window.ironFrontLocalAccountAdmin?.listAccounts() || []).find(item => item.id === localSelect.value);
      if (account && !account.banned) {
        const result = window.ironFrontLocalAccountAdmin.banAccount(localSelect.value);
        renderLocalAccounts();
        $('localAccountsStatus').textContent = result.ok ? 'ACCOUNT BANNED ON THIS DEVICE.' : (result.message || 'ACCOUNT ACTION FAILED.');
      } else if ($('localAccountsStatus')) $('localAccountsStatus').textContent = 'SELECT AN ACTIVE EMAIL/PASSWORD ACCOUNT.';
    } else if ($('localAccountsStatus')) $('localAccountsStatus').textContent = 'SELECT AN ACCOUNT FIRST.';
  });
  if (localUnbanButton) localUnbanButton.addEventListener('click', () => {
    if (localSelect && localSelect.value) {
      const account = (window.ironFrontLocalAccountAdmin?.listAccounts() || []).find(item => item.id === localSelect.value);
      if (account && account.banned) {
        const result = window.ironFrontLocalAccountAdmin.unbanAccount(localSelect.value);
        renderLocalAccounts();
        $('localAccountsStatus').textContent = result.ok ? 'ACCOUNT UNBANNED ON THIS DEVICE.' : (result.message || 'ACCOUNT ACTION FAILED.');
      } else if ($('localAccountsStatus')) $('localAccountsStatus').textContent = 'SELECT A BANNED EMAIL/PASSWORD ACCOUNT.';
    } else if ($('localAccountsStatus')) $('localAccountsStatus').textContent = 'SELECT AN ACCOUNT FIRST.';
  });

  if (load) load.addEventListener('click', loadAccounts);
  if (reload) reload.addEventListener('click', loadAccounts);

  renderLocalAccounts();
  let adminWasVisible = false;
  window.setInterval(function () {
    const controls = $('adminControls');
    const adminVisible = !!(controls && !controls.classList.contains('hidden'));
    if (adminVisible) {
      // Refresh the browser-local directory while the Admin panel is open.
      renderLocalAccounts();
      if (!adminWasVisible) loadAccounts();
    }
    adminWasVisible = adminVisible;
  }, 1000);
  window.addEventListener('storage', function () {
    renderLocalAccounts();
  });
})();