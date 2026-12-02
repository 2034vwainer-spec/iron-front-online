// Deploy with: supabase functions deploy admin-accounts
// Required function secrets: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const respond = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...cors, "Content-Type": "application/json" },
    });

  if (req.method !== "POST") return respond({ error: "METHOD_NOT_ALLOWED" }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anonKey || !serviceKey) return respond({ error: "SERVER_NOT_CONFIGURED" }, 500);

  const authHeader = req.headers.get("Authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return respond({ error: "AUTH_REQUIRED" }, 401);

  const userClient = createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await userClient.auth.getUser(token);
  if (authError || !authData.user) return respond({ error: "INVALID_SESSION" }, 401);

  // Admin status is assigned securely in Supabase Auth app_metadata, never from browser input.
  if (authData.user.app_metadata?.role !== "admin") return respond({ error: "ADMIN_REQUIRED" }, 403);

  let body: { action?: string; userId?: string; banDuration?: string };
  try { body = await req.json(); } catch { return respond({ error: "INVALID_JSON" }, 400); }

  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  if (body.action === "list") {
    // Read every page so accounts are listed even when their owners are offline.
    // Return only the player name and moderation metadata to the Admin interface.
    const allUsers = [];
    const perPage = 1000;
    let page = 1;
    while (true) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
      if (error) return respond({ error: "COULD_NOT_LIST_ACCOUNTS" }, 500);
      allUsers.push(...data.users);
      if (data.users.length < perPage) break;
      page += 1;
    }
    const authUsers = allUsers.map((u) => ({
      id: u.id,
      name: String(u.user_metadata?.player_name ?? "PLAYER").slice(0, 20),
      createdAt: u.created_at,
      lastSignInAt: u.last_sign_in_at ?? null,
      bannedUntil: u.banned_until && new Date(u.banned_until).getTime() > Date.now()
        ? u.banned_until
        : null,
      accountType: "ONLINE ACCOUNT",
    }));
    const { data: legacyRows, error: legacyListError } = await admin
      .from("legacy_player_accounts")
      .select("id, display_name, account_type, created_at, imported_at, banned_until")
      .order("display_name", { ascending: true });
    if (legacyListError) {
      return respond({ error: "COULD_NOT_LIST_LEGACY_ACCOUNTS", detail: legacyListError.message }, 500);
    }
    const legacyUsers = (legacyRows ?? []).map((row) => ({
      id: row.id,
      name: String(row.display_name ?? "PLAYER").slice(0, 20),
      createdAt: row.created_at ?? row.imported_at,
      lastSignInAt: null,
      bannedUntil: row.banned_until && new Date(row.banned_until).getTime() > Date.now()
        ? row.banned_until
        : null,
      accountType: row.account_type === "legacy_email"
        ? "IMPORTED EMAIL ACCOUNT"
        : row.account_type === "legacy_guest"
          ? "IMPORTED GUEST PROFILE"
          : "IMPORTED LOCAL PROFILE",
    }));
    const users = [...authUsers, ...legacyUsers].sort((a, b) =>
      String(a.name).localeCompare(String(b.name))
    );
    return respond({
      users,
      total: users.length,
      onlineAccounts: authUsers.length,
      importedLegacyAccounts: legacyUsers.length,
    });
  }

  if (body.action === "lock_all" || body.action === "unlock_all") {
    // Lock or unlock every registered Supabase account, including users who are offline.
    // Never lock the administrator who is running this action.
    const allUsers = [];
    const perPage = 1000;
    let page = 1;
    while (true) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
      if (error) return respond({ error: "COULD_NOT_LIST_ACCOUNTS" }, 500);
      allUsers.push(...data.users);
      if (data.users.length < perPage) break;
      page += 1;
    }

    let updated = 0;
    let skipped = 0;
    let failed = 0;
    const update = body.action === "lock_all"
      ? { ban_duration: "876000h" }
      : { ban_duration: "none" };

    for (const user of allUsers) {
      if (user.id === authData.user.id) {
        skipped += 1;
        continue;
      }
      const { error } = await admin.auth.admin.updateUserById(user.id, update);
      if (error) failed += 1;
      else updated += 1;
    }

    const legacyUntil = body.action === "lock_all"
      ? new Date(Date.now() + 100 * 365.25 * 24 * 60 * 60 * 1000).toISOString()
      : null;
    const { data: legacyUpdated, error: legacyBulkError } = await admin
      .from("legacy_player_accounts")
      .update({ banned_until: legacyUntil })
      .not("id", "is", null)
      .select("id");
    if (legacyBulkError) failed += 1;

    return respond({
      ok: failed === 0,
      action: body.action,
      total: allUsers.length + (legacyUpdated?.length ?? 0),
      updated: updated + (legacyUpdated?.length ?? 0),
      skipped,
      failed,
    }, failed ? 207 : 200);
  }

  if ((body.action === "ban" || body.action === "unban") && typeof body.userId === "string") {
    const userId = body.userId.trim();
    const isLegacyId = /^legacy-(email|profile|guest)-[a-f0-9]{64}$/i.test(userId);
    if (!isLegacyId && !/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(userId)) {
      return respond({ error: "INVALID_USER_ID" }, 400);
    }
    if (!isLegacyId && userId === authData.user.id) return respond({ error: "CANNOT_BAN_SELF" }, 400);

    // Accept only the durations offered by the Admin UI; never accept arbitrary input.
    const allowedDurations: Record<string, string> = {
      "1h": "1h",
      "1d": "24h",
      "7d": "168h",
      "30d": "720h",
      "permanent": "876000h",
    };
    const selectedDuration = typeof body.banDuration === "string" ? body.banDuration : "permanent";
    if (body.action === "ban" && !Object.prototype.hasOwnProperty.call(allowedDurations, selectedDuration)) {
      return respond({ error: "INVALID_BAN_DURATION" }, 400);
    }

    if (isLegacyId) {
      const bannedUntil = body.action === "ban"
        ? new Date(Date.now() + (
            selectedDuration === "1h" ? 60 * 60 * 1000 :
            selectedDuration === "1d" ? 24 * 60 * 60 * 1000 :
            selectedDuration === "7d" ? 7 * 24 * 60 * 60 * 1000 :
            selectedDuration === "30d" ? 30 * 24 * 60 * 60 * 1000 :
            100 * 365.25 * 24 * 60 * 60 * 1000
          )).toISOString()
        : null;
      const { data: legacyUpdated, error: legacyUpdateError } = await admin
        .from("legacy_player_accounts")
        .update({ banned_until: bannedUntil })
        .eq("id", userId)
        .select("id, banned_until")
        .maybeSingle();
      if (legacyUpdateError) {
        return respond({ error: "LEGACY_ACCOUNT_ACTION_FAILED", detail: legacyUpdateError.message }, 400);
      }
      if (!legacyUpdated) return respond({ error: "LEGACY_ACCOUNT_NOT_FOUND" }, 404);
      const activeBan = !!legacyUpdated.banned_until &&
        new Date(legacyUpdated.banned_until).getTime() > Date.now();
      if (body.action === "ban" && !activeBan) return respond({ error: "BAN_NOT_CONFIRMED" }, 502);
      if (body.action === "unban" && activeBan) return respond({ error: "UNBAN_NOT_CONFIRMED" }, 502);
      return respond({
        ok: true,
        action: body.action,
        banDuration: body.action === "ban" ? selectedDuration : null,
        bannedUntil: activeBan ? legacyUpdated.banned_until : null,
        legacy: true,
      });
    }

    const update = body.action === "ban"
      ? { ban_duration: allowedDurations[selectedDuration] }
      : { ban_duration: "none" };
    const { error: updateError } = await admin.auth.admin.updateUserById(userId, update);
    if (updateError) {
      return respond({ error: "ACCOUNT_ACTION_FAILED", detail: updateError.message }, 400);
    }

    // Read the account back from Auth. Do not tell the Admin UI that the action
    // succeeded until the ban state stored by Supabase matches the requested action.
    const { data: verifiedData, error: verifyError } = await admin.auth.admin.getUserById(userId);
    if (verifyError || !verifiedData.user) {
      return respond({
        error: "BAN_VERIFY_FAILED",
        detail: verifyError?.message ?? "ACCOUNT_NOT_FOUND_AFTER_UPDATE"
      }, 502);
    }
    const verifiedBanUntil = verifiedData.user.banned_until ?? null;
    const isCurrentlyBanned = !!verifiedBanUntil &&
      new Date(verifiedBanUntil).getTime() > Date.now();

    if (body.action === "ban" && !isCurrentlyBanned) {
      return respond({ error: "BAN_NOT_CONFIRMED" }, 502);
    }
    if (body.action === "unban" && isCurrentlyBanned) {
      return respond({ error: "UNBAN_NOT_CONFIRMED" }, 502);
    }

    return respond({
      ok: true,
      action: body.action,
      banDuration: body.action === "ban" ? selectedDuration : null,
      bannedUntil: isCurrentlyBanned ? verifiedBanUntil : null
    });
  }

  return respond({ error: "UNKNOWN_ACTION" }, 400);
});
