/* IRON FRONT account authentication
   Uses Supabase Auth. Passwords are sent directly to the auth provider over HTTPS;
   this game does not write passwords to localStorage or its own database.
*/
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const config = window.IRON_FRONT_AUTH_CONFIG || {};
  let client = null;
  let busy = false;
  let passwordRecoveryFlow = false;
  const MINIMUM_AGE = 13;
  const LOCAL_ACCOUNTS_KEY = 'ironfront-local-accounts-v1';
  const LOCAL_SESSION_KEY = 'ironfront-local-session-v1';
  const LOCAL_BANS_KEY = 'ironfront-local-account-bans-v1';
  const LOCAL_PROFILE_BANS_KEY = 'ironfront-local-profile-bans-v1';

  function readLocalAccounts() {
    try {
      const value = JSON.parse(localStorage.getItem(LOCAL_ACCOUNTS_KEY) || '[]');
      return Array.isArray(value) ? value : [];
    } catch (error) {
      return [];
    }
  }

  function writeLocalAccounts(accounts) {
    localStorage.setItem(LOCAL_ACCOUNTS_KEY, JSON.stringify(accounts));
  }

  function readLocalAccountBans() {
    try {
      const value = JSON.parse(localStorage.getItem(LOCAL_BANS_KEY) || '{}');
      return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    } catch (error) {
      return {};
    }
  }

  function localAccountBanRecord(account) {
    if (!account) return null;
    const bans = readLocalAccountBans();
    const idKey = String(account.id || '');
    const emailKey = 'email:' + String(account.email || '').trim().toLowerCase();
    return bans[idKey] || (emailKey !== 'email:' ? bans[emailKey] : null) || null;
  }

  function localAccountIsBanned(account) {
    return !!localAccountBanRecord(account);
  }

  function normalizeProfileName(name) {
    return String(name || '').trim().replace(/\s+/g, ' ').toLowerCase();
  }

  function readLocalProfileBans() {
    try {
      const value = JSON.parse(localStorage.getItem(LOCAL_PROFILE_BANS_KEY) || '{}');
      return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    } catch (error) { return {}; }
  }

  function localProfileIsBanned(name) {
    const key = normalizeProfileName(name);
    return !!(key && readLocalProfileBans()[key]);
  }

  function collectKnownLocalProfileNames() {
    const names = new Map();
    const add = function (raw) {
      if (!raw || typeof raw !== 'object' || raw.email) return;
      const name = String(raw.name || raw.player_name || raw.username ||
        (raw.user_metadata && raw.user_metadata.player_name) || '').trim().replace(/\s+/g, ' ');
      const key = normalizeProfileName(name);
      if (key) names.set(key, name.slice(0, 20));
    };
    try {
      const directory = JSON.parse(localStorage.getItem('ironfront-profile-accounts-v1') || '[]');
      if (Array.isArray(directory)) directory.forEach(add);
    } catch (error) {}
    try { add(JSON.parse(localStorage.getItem('ironfront-local-profile-v1') || 'null')); } catch (error) {}
    try {
      const guestName = String(localStorage.getItem('ironfront-offline-player-v1') || '').trim();
      const key = normalizeProfileName(guestName);
      if (key) names.set(key, guestName.slice(0, 20));
    } catch (error) {}
    return [...names.entries()].map(([key, name]) => ({ key, name }));
  }

  // Collect only public account-directory fields. Never upload password hashes or salts.
  function collectLegacyAccountsForSync() {
    const rows = new Map();
    const add = function (raw, fallbackKind) {
      if (!raw || typeof raw !== 'object') return;
      const name = String(raw.name || raw.player_name || raw.username ||
        (raw.user_metadata && raw.user_metadata.player_name) || '').trim().replace(/\s+/g, ' ').slice(0, 20);
      if (name.length < 3) return;
      const email = String(raw.email || '').trim().toLowerCase();
      const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
      const kind = validEmail ? 'email' : (fallbackKind || (raw.type === 'GUEST PROFILE' ? 'guest' : 'profile'));
      const identity = validEmail ? 'email:' + email : kind + ':' + name.toLowerCase();
      if (!rows.has(identity)) {
        rows.set(identity, {
          name,
          ...(validEmail ? { email } : {}),
          createdAt: raw.createdAt || raw.created_at || null,
          kind
        });
      }
    };

    readLocalAccounts().forEach((account) => add(account, 'email'));
    try {
      const directory = JSON.parse(localStorage.getItem('ironfront-profile-accounts-v1') || '[]');
      if (Array.isArray(directory)) directory.forEach((profile) => add(profile, profile && profile.type === 'GUEST PROFILE' ? 'guest' : 'profile'));
    } catch (error) {}
    try { add(JSON.parse(localStorage.getItem('ironfront-local-profile-v1') || 'null'), 'profile'); } catch (error) {}

    // Recover older formats used by previous IRON FRONT builds.
    try {
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i) || '';
        if (!/iron.?front/i.test(key) || key === LOCAL_ACCOUNTS_KEY) continue;
        const rawValue = localStorage.getItem(key);
        if (!rawValue) continue;
        let parsed;
        try { parsed = JSON.parse(rawValue); } catch (error) {
          if (/offline-player/i.test(key)) add({ name: rawValue.trim() }, 'guest');
          continue;
        }
        if (Array.isArray(parsed)) parsed.forEach((entry) => add(entry, 'profile'));
        else if (parsed && typeof parsed === 'object') add(parsed, /offline-player/i.test(key) ? 'guest' : 'profile');
      }
    } catch (error) {}

    try {
      const guestName = String(localStorage.getItem('ironfront-offline-player-v1') || '').trim();
      if (guestName) add({ name: guestName }, 'guest');
    } catch (error) {}
    return Array.from(rows.values()).slice(0, 500);
  }

  let legacySyncInFlight = false;
  let legacySyncSignature = '';
  async function syncLegacyBrowserAccounts() {
    if (!client || legacySyncInFlight) return null;
    const { data: sessionData, error: sessionError } = await client.auth.getSession();
    if (sessionError) throw sessionError;
    const session = sessionData && sessionData.session;
    if (!session || !session.user) return null;
    const accounts = collectLegacyAccountsForSync();
    const signature = session.user.id + ':' + JSON.stringify(accounts);
    if (legacySyncSignature === signature) return window.ironFrontLegacySyncResult || null;
    if (!accounts.length) {
      legacySyncSignature = signature;
      return { ok: true, received: 0, imported: 0, skippedExistingAuth: 0 };
    }
    legacySyncInFlight = true;
    try {
      const { data, error } = await client.functions.invoke('legacy-account-sync', {
        body: { action: 'sync', accounts }
      });
      if (error) throw error;
      if (!data || data.ok !== true) throw new Error((data && data.error) || 'LEGACY_IMPORT_NOT_CONFIRMED');
      window.ironFrontLegacySyncResult = data;
      legacySyncSignature = signature;
      if (data.blocked) {
        await client.auth.signOut().catch(() => {});
        setAuthenticatedUser(null);
        setStatus('THIS PLAYER ACCOUNT MATCHES A BANNED LEGACY RECORD. ACCESS IS BLOCKED.', true);
      }
      return data;
    } finally {
      legacySyncInFlight = false;
    }
  }
  window.ironFrontSyncLegacyAccounts = syncLegacyBrowserAccounts;

  // The offline account list is device-local. It never exposes password hashes or salts.
  window.ironFrontLocalAccountAdmin = {
    listAccounts: function () {
      const bans = readLocalAccountBans();
      return readLocalAccounts().map(function (account) {
        return {
          id: String(account.id),
          name: String(account.name || 'PLAYER'),
          email: String(account.email || ''),
          createdAt: account.createdAt || null,
          banned: !!localAccountBanRecord(account),
          bannedAt: localAccountBanRecord(account) ? localAccountBanRecord(account).bannedAt : null
        };
      });
    },
    banAccount: function (id) {
      const account = readLocalAccounts().find(function (item) { return String(item.id) === String(id); });
      if (!account) return { ok: false, message: 'ACCOUNT NOT FOUND ON THIS DEVICE.' };
      const currentUser = window.ironFrontAuthUser;
      const isCurrentAccount = !!(currentUser && currentUser.id === 'local-' + String(account.id));
      const bans = readLocalAccountBans();
      const banRecord = { email: account.email, name: account.name, bannedAt: new Date().toISOString() };
      bans[String(account.id)] = banRecord;
      if (account.email) bans['email:' + String(account.email).trim().toLowerCase()] = banRecord;
      try {
        localStorage.setItem(LOCAL_BANS_KEY, JSON.stringify(bans));
      } catch (error) {
        return { ok: false, message: 'COULD NOT SAVE THE ACCOUNT BAN.' };
      }
      // A moderator may intentionally ban the account currently signed in.
      // End that local session but keep the separate Admin panel open.
      if (localStorage.getItem(LOCAL_SESSION_KEY) === account.email) {
        localStorage.removeItem(LOCAL_SESSION_KEY);
        setAuthenticatedUser(null);
        if (window.ironFrontAdminUnlocked && typeof window.ironFrontOpenAdmin === 'function') {
          window.ironFrontOpenAdmin();
        }
        setStatus('THIS ACCOUNT WAS BANNED ON THIS DEVICE AND SIGNED OUT.', true);
      }
      return { ok: true, selfBanned: isCurrentAccount };
    },
    unbanAccount: function (id) {
      const account = readLocalAccounts().find(function (item) { return String(item.id) === String(id); });
      const bans = readLocalAccountBans();
      const emailKey = account && account.email ? 'email:' + String(account.email).trim().toLowerCase() : '';
      if (!bans[String(id)] && !(emailKey && bans[emailKey])) {
        return { ok: false, message: 'ACCOUNT IS NOT BANNED ON THIS DEVICE.' };
      }
      delete bans[String(id)];
      if (emailKey) delete bans[emailKey];
      localStorage.setItem(LOCAL_BANS_KEY, JSON.stringify(bans));
      return { ok: true };
    },
    isProfileBanned: function (name) { return localProfileIsBanned(name); },
    banProfile: function (name) {
      const key = normalizeProfileName(name);
      if (!key) return { ok: false, message: 'PROFILE NAME IS EMPTY.' };
      const bans = readLocalProfileBans();
      bans[key] = { name: String(name).trim().slice(0, 20), bannedAt: new Date().toISOString() };
      try { localStorage.setItem(LOCAL_PROFILE_BANS_KEY, JSON.stringify(bans)); }
      catch (error) { return { ok: false, message: 'COULD NOT SAVE THE PROFILE BAN.' }; }
      const current = window.ironFrontAuthUser;
      const currentName = current && current.user_metadata && current.user_metadata.player_name;
      if (current && current.offline && normalizeProfileName(currentName) === key) {
        localStorage.removeItem('ironfront-offline-player-v1');
        setAuthenticatedUser(null);
        if (window.ironFrontAdminUnlocked && typeof window.ironFrontOpenAdmin === 'function') window.ironFrontOpenAdmin();
        setStatus('THIS OFFLINE PROFILE WAS BANNED ON THIS DEVICE.', true);
      }
      return { ok: true };
    },
    unbanProfile: function (name) {
      const key = normalizeProfileName(name);
      const bans = readLocalProfileBans();
      if (!key || !bans[key]) return { ok: false, message: 'PROFILE IS NOT BANNED ON THIS DEVICE.' };
      delete bans[key];
      try { localStorage.setItem(LOCAL_PROFILE_BANS_KEY, JSON.stringify(bans)); }
      catch (error) { return { ok: false, message: 'COULD NOT UPDATE THE PROFILE BAN LIST.' }; }
      return { ok: true };
    },
    lockAllAccounts: function () {
      const accounts = readLocalAccounts();
      const accountBans = readLocalAccountBans();
      const profileBans = readLocalProfileBans();
      const currentUser = window.ironFrontAuthUser;
      const currentAccount = currentUser && currentUser.localAccount
        ? accounts.find(function (account) { return currentUser.id === 'local-' + String(account.id); })
        : null;
      const currentName = currentUser && currentUser.user_metadata
        ? normalizeProfileName(currentUser.user_metadata.player_name)
        : '';
      let lockedAccounts = 0;
      let lockedProfiles = 0;
      let skipped = 0;
      const now = new Date().toISOString();

      accounts.forEach(function (account) {
        if (currentAccount && String(currentAccount.id) === String(account.id)) {
          skipped += 1;
          return;
        }
        const id = String(account.id);
        accountBans[id] = {
          email: account.email,
          name: account.name,
          bannedAt: now
        };
        lockedAccounts += 1;
      });

      const profiles = collectKnownLocalProfileNames();
      profiles.forEach(function (profile) {
        if (currentName && profile.key === currentName) {
          skipped += 1;
          return;
        }
        profileBans[profile.key] = { name: profile.name, bannedAt: now };
        lockedProfiles += 1;
      });

      try {
        localStorage.setItem(LOCAL_BANS_KEY, JSON.stringify(accountBans));
        localStorage.setItem(LOCAL_PROFILE_BANS_KEY, JSON.stringify(profileBans));
        return {
          ok: true,
          locked: lockedAccounts + lockedProfiles,
          lockedAccounts: lockedAccounts,
          lockedProfiles: lockedProfiles,
          skipped: skipped,
          total: accounts.length + profiles.length
        };
      } catch (error) {
        return { ok: false, message: 'COULD NOT SAVE THE LOCAL ACCOUNT AND PROFILE LOCK LISTS.' };
      }
    },
    unlockAllAccounts: function () {
      try {
        const accountBans = readLocalAccountBans();
        const profileBans = readLocalProfileBans();
        const unlockedAccounts = Object.keys(accountBans).length;
        const unlockedProfiles = Object.keys(profileBans).length;
        localStorage.setItem(LOCAL_BANS_KEY, JSON.stringify({}));
        localStorage.setItem(LOCAL_PROFILE_BANS_KEY, JSON.stringify({}));
        return {
          ok: true,
          unlocked: unlockedAccounts + unlockedProfiles,
          unlockedAccounts: unlockedAccounts,
          unlockedProfiles: unlockedProfiles
        };
      } catch (error) {
        return { ok: false, message: 'COULD NOT CLEAR THE LOCAL ACCOUNT AND PROFILE LOCK LISTS.' };
      }
    }
  };

  function bytesToHex(bytes) {
    return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  }

  async function hashLocalPassword(password, saltHex) {
    if (!window.crypto || !window.crypto.subtle) {
      throw new Error('SECURE PASSWORD STORAGE IS NOT AVAILABLE IN THIS BROWSER. OPEN THE GAME USING HTTPS.');
    }
    const salt = saltHex
      ? new Uint8Array(saltHex.match(/.{2}/g).map(byte => parseInt(byte, 16)))
      : window.crypto.getRandomValues(new Uint8Array(16));
    const key = await window.crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(password),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const bits = await window.crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt, iterations: 120000, hash: 'SHA-256' },
      key,
      256
    );
    return { salt: bytesToHex(salt), hash: bytesToHex(new Uint8Array(bits)) };
  }

  function localAccountUser(account) {
    return {
      id: 'local-' + account.id,
      email: account.email,
      user_metadata: { player_name: account.name },
      offline: true,
      localAccount: true
    };
  }
  function setStatus(message, isError) {
    const node = $('loginStatus');
    if (!node) return;
    node.textContent = message;
    node.classList.toggle('error', !!isError);
  }

  function setBusy(value) {
    busy = value;
    ['loginSubmit', 'signupSubmit'].forEach((id) => {
      const button = $(id);
      if (button) button.disabled = value;
    });
  }

  function switchForm(mode) {
    const forms = {
      login: 'authLoginForm',
      signup: 'authSignupForm',
      reset: 'authResetForm',
      update: 'authUpdatePasswordForm'
    };
    Object.keys(forms).forEach((key) => {
      $(forms[key]).classList.toggle('hidden', key !== mode);
    });
    $('authLoginTab').classList.toggle('selected', mode === 'login');
    $('authSignupTab').classList.toggle('selected', mode === 'signup');
    $('authLoginTab').setAttribute('aria-selected', mode === 'login' ? 'true' : 'false');
    $('authSignupTab').setAttribute('aria-selected', mode === 'signup' ? 'true' : 'false');

    const headings = {
      login: ['SIGN IN', 'Enter your account details to continue.'],
      signup: ['CREATE ACCOUNT', 'Create a player identity to access the game.'],
      reset: ['RESET PASSWORD', 'Request a secure password reset email.'],
      update: ['NEW PASSWORD', 'Choose a new password for your account.']
    };
    $('authHeading').textContent = headings[mode][0];
    $('authSubheading').textContent = headings[mode][1];
  }

  function fillBirthOptions() {
    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];
    monthNames.forEach((month, index) => {
      const option = document.createElement('option');
      option.value = String(index + 1);
      option.textContent = month;
      $('birthMonth').appendChild(option);
    });

    const currentYear = new Date().getFullYear();
    for (let year = currentYear; year >= 1900; year -= 1) {
      const option = document.createElement('option');
      option.value = String(year);
      option.textContent = String(year);
      $('birthYear').appendChild(option);
    }
  }

  function passesMinimumAge(monthValue, yearValue) {
    const month = Number(monthValue);
    const year = Number(yearValue);
    const now = new Date();
    if (!month || !year || month < 1 || month > 12 || year > now.getFullYear()) return false;
    let age = now.getFullYear() - year;
    if (month > now.getMonth() + 1) age -= 1;
    return age >= MINIMUM_AGE;
  }

  function setAuthenticatedUser(user) {
    window.ironFrontAuthUser = user || null;
    window.ironFrontLoginComplete = !!user;

    if (user && !user.offline && !user.localAccount && client) {
      syncLegacyBrowserAccounts().then((result) => {
        if (result && typeof window.ironFrontRefreshAccounts === 'function') {
          window.ironFrontRefreshAccounts();
        }
      }).catch((error) => {
        window.ironFrontLegacySyncError = error && error.message ? error.message : String(error);
      });
    }

    if (typeof window.ironFrontUpdatePlayerBadge === 'function') {
      window.ironFrontUpdatePlayerBadge();
    } else if ($('playerLabel')) {
      const playerName = user && user.user_metadata && user.user_metadata.player_name;
      $('playerLabel').textContent = playerName || (user && user.email ? user.email.split('@')[0] : 'GUEST');
    }

    if (user) {
      setStatus(user.localAccount
        ? 'LOCAL ACCOUNT READY — THIS ACCOUNT WORKS ONLY ON THIS DEVICE.'
        : user.offline
          ? 'OFFLINE PROFILE READY — ONLINE ACCOUNT SERVICE IS NOT CONNECTED.'
          : 'ACCOUNT VERIFIED — ACCESS GRANTED.', false);
      if (typeof window.ironFrontSetScreen === 'function') {
        window.ironFrontSetScreen('menu');
      }
    } else if (typeof window.ironFrontSetScreen === 'function') {
      window.ironFrontSetScreen('login');
    }
  }

  function niceError(error) {
    const message = error && error.message ? error.message : 'Something went wrong. Please try again.';
    if (/invalid login credentials/i.test(message)) return 'EMAIL OR PASSWORD NOT RECOGNIZED.';
    if (/email not confirmed/i.test(message)) return 'PLEASE CONFIRM YOUR EMAIL BEFORE SIGNING IN.';
    if (/password should be at least/i.test(message)) return 'PASSWORD DOES NOT MEET THE MINIMUM LENGTH.';
    if (/user already registered/i.test(message)) return 'AN ACCOUNT MAY ALREADY EXIST. TRY SIGNING IN.';
    return message.toUpperCase();
  }

  function requireClient() {
    if (client) return true;
    setStatus('ONLINE SIGN-IN IS UNAVAILABLE. CREATE AN OFFLINE PROFILE TO PLAY ON THIS DEVICE.', false);
    return false;
  }

  async function signIn(event) {
    event.preventDefault();
    if (busy) return;
    const email = String($('loginEmail')?.value || '').trim().toLowerCase();
    const password = $('loginPassword').value;
    if (!email || !password) {
      setStatus('ENTER YOUR EMAIL AND PASSWORD.', true);
      return;
    }
    setBusy(true);
    setStatus('VERIFYING ACCOUNT…', false);
    try {
      if (!client) {
        const account = readLocalAccounts().find(item => item.email === email);
        if (!account) {
          setStatus('ACCOUNT NOT FOUND ON THIS DEVICE. CREATE AN ACCOUNT FIRST.', true);
          return;
        }
        if (localAccountIsBanned(account)) {
          setStatus('THIS ACCOUNT HAS BEEN BANNED ON THIS DEVICE.', true);
          return;
        }
        const checked = await hashLocalPassword(password, account.salt);
        if (checked.hash !== account.hash) {
          setStatus('EMAIL OR PASSWORD NOT RECOGNIZED.', true);
          return;
        }
        localStorage.setItem(LOCAL_SESSION_KEY, email);
        setAuthenticatedUser(localAccountUser(account));
        $('authLoginForm').reset();
        return;
      }

      const result = await client.auth.signInWithPassword({ email, password });
      if (result.error) throw result.error;
      if (!result.data || !result.data.session || !result.data.user) {
        setStatus('SIGN IN DID NOT RETURN A VALID SESSION. TRY AGAIN.', true);
        return;
      }
      setAuthenticatedUser(result.data.user);
      $('authLoginForm').reset();
    } catch (error) {
      // Older builds kept email/password accounts only in this browser. When the
      // central Auth account does not exist yet, verify the entered password
      // against that legacy record, then create the same account centrally.
      const legacyAccount = readLocalAccounts().find((item) =>
        String(item.email || '').trim().toLowerCase() === email
      );
      const rawError = error && error.message ? error.message : String(error || '');
      if (client && legacyAccount && /invalid login credentials/i.test(rawError)) {
        try {
          if (localAccountIsBanned(legacyAccount)) {
            setStatus('THIS LEGACY ACCOUNT IS BANNED ON THIS DEVICE.', true);
            return;
          }
          const checked = await hashLocalPassword(password, legacyAccount.salt);
          if (checked.hash !== legacyAccount.hash) {
            setStatus('EMAIL OR PASSWORD NOT RECOGNIZED.', true);
            return;
          }
          const migrated = await client.auth.signUp({
            email,
            password,
            options: {
              data: { player_name: String(legacyAccount.name || 'PLAYER').slice(0, 20) },
              emailRedirectTo: window.location.origin + window.location.pathname
            }
          });
          if (migrated.error) {
            if (/user already registered/i.test(migrated.error.message || '')) {
              setStatus('THIS EMAIL IS ALREADY REGISTERED ONLINE. SIGN IN WITH ITS ONLINE PASSWORD OR RESET IT.', true);
            } else {
              setStatus(niceError(migrated.error), true);
            }
            return;
          }
          if (migrated.data && migrated.data.session && migrated.data.user) {
            setAuthenticatedUser(migrated.data.user);
            $('authLoginForm').reset();
            setStatus('OLD LOCAL ACCOUNT MIGRATED TO THE CENTRAL ACCOUNT SYSTEM.', false);
          } else {
            switchForm('login');
            $('loginEmail').value = email;
            setStatus('OLD ACCOUNT VERIFIED AND MIGRATED. CHECK YOUR EMAIL TO CONFIRM, THEN SIGN IN.', false);
          }
          return;
        } catch (migrationError) {
          setStatus(niceError(migrationError), true);
          return;
        }
      }
      setStatus(niceError(error), true);
    } finally {
      setBusy(false);
    }
  }

  async function signUp(event) {
    event.preventDefault();
    if (busy) return;
    const name = $('signupName').value.trim().replace(/\s+/g, ' ');
    const email = String($('signupEmail')?.value || '').trim().toLowerCase();
    const password = $('signupPassword').value;
    const confirm = $('signupConfirm').value;

    if (name.length < 3 || name.length > 20) {
      setStatus('PLAYER NAME MUST HAVE 3 TO 20 CHARACTERS.', true);
      return;
    }
    if (!email || !email.includes('@')) {
      setStatus('ENTER A VALID EMAIL ADDRESS.', true);
      return;
    }
    if (password.length < 8) {
      setStatus('USE A PASSWORD WITH AT LEAST 8 CHARACTERS.', true);
      return;
    }
    if (password !== confirm) {
      setStatus('THE PASSWORDS DO NOT MATCH.', true);
      return;
    }
    if (!passesMinimumAge($('birthMonth').value, $('birthYear').value)) {
      setStatus('CHECK THE BIRTH MONTH AND YEAR. THIS GAME REQUIRES THE MINIMUM AGE.', true);
      return;
    }

    setBusy(true);
    setStatus('CREATING ACCOUNT…', false);
    try {
      if (!client) {
        const accounts = readLocalAccounts();
        if (accounts.some(item => item.email === email)) {
          setStatus('THIS EMAIL ALREADY HAS AN ACCOUNT ON THIS DEVICE. SIGN IN INSTEAD.', true);
          switchForm('login');
          $('loginEmail').value = email;
          return;
        }
        const passwordData = await hashLocalPassword(password);
        const account = {
          id: window.crypto && window.crypto.randomUUID
            ? window.crypto.randomUUID()
            : Date.now().toString(36) + Math.random().toString(36).slice(2),
          name,
          email,
          createdAt: new Date().toISOString(),
          salt: passwordData.salt,
          hash: passwordData.hash
        };
        accounts.push(account);
        writeLocalAccounts(accounts);
        localStorage.setItem(LOCAL_SESSION_KEY, email);
        $('authSignupForm').reset();
        setAuthenticatedUser(localAccountUser(account));
        setStatus('ACCOUNT CREATED. YOU CAN SIGN IN ON THIS DEVICE WITH YOUR EMAIL AND PASSWORD.', false);
        return;
      }

      const result = await client.auth.signUp({
        email,
        password,
        options: {
          data: { player_name: name },
          emailRedirectTo: window.location.origin + window.location.pathname
        }
      });
      if (result.error) throw result.error;

      $('authSignupForm').reset();
      if (result.data && result.data.session && result.data.user) {
        setAuthenticatedUser(result.data.user);
      } else {
        switchForm('login');
        $('loginEmail').value = email;
        setStatus('ACCOUNT CREATED. CHECK YOUR EMAIL AND CONFIRM IT BEFORE SIGNING IN.', false);
      }
    } catch (error) {
      setStatus(niceError(error), true);
    } finally {
      setBusy(false);
    }
  }

  async function requestPasswordReset(event) {
    event.preventDefault();
    if (busy || !requireClient()) return;
    const email = $('resetEmail').value.trim();
    if (!email) {
      setStatus('ENTER THE EMAIL CONNECTED TO YOUR ACCOUNT.', true);
      return;
    }
    setBusy(true);
    setStatus('SENDING PASSWORD RESET REQUEST…', false);
    try {
      const result = await client.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin + window.location.pathname
      });
      if (result.error) throw result.error;
      setStatus('IF THE EMAIL IS REGISTERED, A PASSWORD RESET LINK WILL ARRIVE SOON.', false);
      switchForm('login');
    } catch (error) {
      setStatus(niceError(error), true);
    } finally {
      setBusy(false);
    }
  }

  async function updatePassword(event) {
    event.preventDefault();
    if (busy || !requireClient()) return;
    const password = $('newPassword').value;
    const confirm = $('newPasswordConfirm').value;
    if (password.length < 8 || password !== confirm) {
      setStatus('PASSWORDS MUST MATCH AND HAVE AT LEAST 8 CHARACTERS.', true);
      return;
    }
    setBusy(true);
    setStatus('UPDATING PASSWORD…', false);
    try {
      const result = await client.auth.updateUser({ password });
      if (result.error) throw result.error;
      $('authUpdatePasswordForm').reset();
      setAuthenticatedUser(result.data.user);
      setStatus('PASSWORD UPDATED. YOU ARE SIGNED IN.', false);
    } catch (error) {
      setStatus(niceError(error), true);
    } finally {
      setBusy(false);
    }
  }

  // Global account moderation is allowed only for a server-authorized Supabase admin.
  // The local "nada" panel password only opens the UI; it never grants server privileges.
  window.ironFrontCallAdminAccounts = async function (payload) {
    if (!client) throw new Error('ONLINE ACCOUNT SERVICE IS NOT CONNECTED.');
    const { data: sessionData, error: sessionError } = await client.auth.getSession();
    if (sessionError) throw sessionError;
    if (!sessionData.session) throw new Error('AUTH_REQUIRED');

    // Account roles are stored in app_metadata. A browser session created before
    // the admin role was granted can contain an old JWT, so refresh it once before
    // rejecting the administrator. The Edge Function performs the final server check.
    let token = sessionData.session.access_token;
    let { data: currentData, error: currentError } = await client.auth.getUser(token);
    if (currentError) throw currentError;
    if (!currentData.user) throw new Error('INVALID_SESSION');

    if (currentData.user.app_metadata?.role !== 'admin') {
      const { data: refreshed, error: refreshError } = await client.auth.refreshSession();
      if (refreshError) throw refreshError;
      if (!refreshed || !refreshed.session) throw new Error('AUTH_REQUIRED');
      token = refreshed.session.access_token;
      const checked = await client.auth.getUser(token);
      if (checked.error) throw checked.error;
      currentData = checked.data;
      if (!currentData.user) throw new Error('INVALID_SESSION');
    }

    if (currentData.user.app_metadata?.role !== 'admin') {
      throw new Error('ADMIN_REQUIRED');
    }
    setAuthenticatedUser(currentData.user);

    const { data, error } = await client.functions.invoke('admin-accounts', { body: payload });
    if (error) {
      // Supabase wraps non-2xx function responses in FunctionsHttpError.
      // Read the server's JSON error so the Admin panel can show the actual cause.
      const response = error.context;
      if (response && typeof response.clone === 'function') {
        const body = await response.clone().json().catch(() => null);
        if (body && body.error) {
          throw new Error(String(body.error) + (body.detail ? ': ' + String(body.detail) : ''));
        }
      }
      throw error;
    }
    if (data && data.error) throw new Error(data.error);
    if (payload && (payload.action === 'ban' || payload.action === 'unban') && (!data || data.ok !== true)) {
      throw new Error('ACCOUNT_ACTION_NOT_CONFIRMED');
    }
    return data;
  };

  window.ironFrontSignOut = async function () {
    if (!client) {
      const current = window.ironFrontAuthUser;
      try {
        localStorage.removeItem(LOCAL_SESSION_KEY);
        if (!current || !current.localAccount) {
          localStorage.removeItem('ironfront-offline-player-v1');
        }
      } catch (e) {}
      setAuthenticatedUser(null);
      switchForm(current && current.localAccount ? 'login' : 'signup');
      setStatus(current && current.localAccount
        ? 'SIGNED OUT. YOUR LOCAL ACCOUNT IS STILL SAVED ON THIS DEVICE.'
        : 'OFFLINE PROFILE SIGNED OUT.', false);
      return;
    }
    const result = await client.auth.signOut();
    if (result.error) {
      setStatus(niceError(result.error), true);
      return;
    }
    setAuthenticatedUser(null);
    switchForm('login');
    setStatus('SIGNED OUT. SIGN IN TO ACCESS THE GAME.', false);
  };

  $('guestAccessForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const name = $('guestPlayerName').value.trim().replace(/\s+/g, ' ');
    if (name.length < 3 || name.length > 20) {
      setStatus('PLAYER NAME MUST HAVE 3 TO 20 CHARACTERS.', true);
      return;
    }
    if (localProfileIsBanned(name)) {
      setStatus('THIS OFFLINE PROFILE HAS BEEN BANNED ON THIS DEVICE.', true);
      return;
    }
    try { localStorage.setItem('ironfront-offline-player-v1', name); } catch (e) {}
    const guest = { id: 'offline-' + String(name || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16), user_metadata: { player_name: name }, offline: true };
    setAuthenticatedUser(guest);
    setStatus('OFFLINE GUEST MODE — ONLINE ACCOUNT NOT CONNECTED.', false);
  });

  $('authLoginTab').addEventListener('click', () => {
    switchForm('login');
    setStatus('SIGN IN WITH YOUR VERIFIED PLAYER ACCOUNT.', false);
  });
  $('authSignupTab').addEventListener('click', () => {
    switchForm('signup');
    setStatus('CREATE AN ACCOUNT TO UNLOCK THE GAME.', false);
  });
  $('forgotPassword').addEventListener('click', () => {
    $('resetEmail').value = $('loginEmail').value.trim();
    switchForm('reset');
    setStatus('ENTER YOUR ACCOUNT EMAIL TO REQUEST A RESET LINK.', false);
  });
  $('backToLogin').addEventListener('click', () => {
    switchForm('login');
    setStatus('SIGN IN WITH YOUR ACCOUNT.', false);
  });
  $('authLoginForm').addEventListener('submit', signIn);
  $('authSignupForm').addEventListener('submit', signUp);
  $('authResetForm').addEventListener('submit', requestPasswordReset);
  $('authUpdatePasswordForm').addEventListener('submit', updatePassword);

  fillBirthOptions();
  switchForm('signup');
  window.ironFrontLoginComplete = false;
  if (typeof window.ironFrontSetScreen === 'function') window.ironFrontSetScreen('login');

  const validUrl = typeof config.url === 'string' && /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(config.url.trim());
  const validKey = typeof config.publishableKey === 'string' &&
    config.publishableKey.trim().length > 20 &&
    !/YOUR_|PLACEHOLDER/i.test(config.publishableKey);
  if (!validUrl || !validKey) {
    // Keep email/password fields visible, but never pretend an online account can be created offline.
    $('signupEmail').classList.remove('hidden');
    $('signupEmail').required = true;
    $('signupPassword').classList.remove('hidden');
    $('signupPassword').required = true;
    $('signupConfirm').classList.remove('hidden');
    $('signupConfirm').required = true;
    $('signupSubmit').innerHTML = 'CREATE PLAYER ACCOUNT <span>→</span>';
    $('authSubheading').textContent = 'Email and password registration needs the online account service. You can use the separate offline profile option below.';
    $('guestAccessForm').classList.remove('hidden');
    const savedEmail = (() => { try { return localStorage.getItem(LOCAL_SESSION_KEY) || ''; } catch (e) { return ''; } })();
    const savedAccount = savedEmail ? readLocalAccounts().find(item => item.email === savedEmail) : null;
    if (savedAccount && localAccountIsBanned(savedAccount)) {
      localStorage.removeItem(LOCAL_SESSION_KEY);
      setStatus('THIS ACCOUNT HAS BEEN BANNED ON THIS DEVICE.', true);
    } else if (savedAccount) {
      setAuthenticatedUser(localAccountUser(savedAccount));
    } else {
      const savedName = (() => { try { return localStorage.getItem('ironfront-offline-player-v1') || ''; } catch (e) { return ''; } })();
      if (savedName && localProfileIsBanned(savedName)) {
        localStorage.removeItem('ironfront-offline-player-v1');
        setStatus('THIS OFFLINE PROFILE HAS BEEN BANNED ON THIS DEVICE.', true);
      } else if (savedName) {
        const returningPlayer = {
          id: 'offline-' + String(savedName || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16),
          user_metadata: { player_name: savedName },
          offline: true
        };
        setAuthenticatedUser(returningPlayer);
      } else {
        setStatus('CREATE AN ACCOUNT BELOW TO ENTER THE GAME.', false);
      }
    }
    return;
  }
  if (!window.supabase || typeof window.supabase.createClient !== 'function') {
    setStatus('ACCOUNT LIBRARY COULD NOT LOAD. CHECK YOUR INTERNET CONNECTION AND REFRESH.', true);
    return;
  }

  try {
    client = window.supabase.createClient(config.url.trim(), config.publishableKey.trim(), {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true
      }
    });
    client.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        passwordRecoveryFlow = true;
        window.ironFrontLoginComplete = false;
        if (typeof window.ironFrontSetScreen === 'function') window.ironFrontSetScreen('login');
        switchForm('update');
        setStatus('RESET LINK VERIFIED. CHOOSE A NEW PASSWORD.', false);
        return;
      }
      if (event === 'SIGNED_OUT') {
        setAuthenticatedUser(null);
        return;
      }
      if (session && session.user && !passwordRecoveryFlow) setAuthenticatedUser(session.user);
    });
    client.auth.getSession().then(({ data, error }) => {
      if (passwordRecoveryFlow) return;
      if (error) {
        setStatus('COULD NOT RESTORE YOUR ACCOUNT SESSION. SIGN IN AGAIN.', true);
        setAuthenticatedUser(null);
        return;
      }
      if (data && data.session && data.session.user) setAuthenticatedUser(data.session.user);
      else setAuthenticatedUser(null);
    }).catch(() => {
      setAuthenticatedUser(null);
      setStatus('COULD NOT CHECK YOUR ACCOUNT SESSION. REFRESH AND TRY AGAIN.', true);
    });
  } catch (error) {
    client = null;
    setStatus('ACCOUNT SERVICE COULD NOT START. CHECK auth-config.js.', true);
  }
})();
