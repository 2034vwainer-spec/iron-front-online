import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req: Request) => {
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

  let body: { action?: string; accounts?: Array<Record<string, unknown>> };
  try { body = await req.json(); } catch { return respond({ error: "INVALID_JSON" }, 400); }
  if (body.action !== "sync" || !Array.isArray(body.accounts)) {
    return respond({ error: "INVALID_SYNC_REQUEST" }, 400);
  }
  if (body.accounts.length > 500) return respond({ error: "TOO_MANY_ACCOUNTS", max: 500 }, 413);

  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Avoid duplicate legacy rows for accounts already present in central Supabase Auth.
  const authEmails = new Set<string>();
  let page = 1;
  while (true) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) return respond({ error: "COULD_NOT_CHECK_EXISTING_ACCOUNTS" }, 500);
    for (const user of data.users) {
      if (user.email) authEmails.add(user.email.trim().toLowerCase());
    }
    if (data.users.length < 1000) break;
    page += 1;
  }

  const unique = new Map<string, Record<string, unknown>>();
  const knownIds = new Set<string>();
  let skippedExistingAuth = 0;
  for (const raw of body.accounts) {
    const name = String(raw.name ?? raw.player_name ?? "").trim().replace(/\s+/g, " ").slice(0, 20);
    if (name.length < 3) continue;
    const email = String(raw.email ?? "").trim().toLowerCase();
    const hasEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    const accountType = hasEmail
      ? "legacy_email"
      : raw.kind === "guest" || raw.type === "GUEST PROFILE"
        ? "legacy_guest"
        : "legacy_profile";
    const identityValue = hasEmail ? email : name.toLowerCase();
    const identityHash = await sha256(identityValue);
    const id = `legacy-${accountType.replace("legacy_", "")}-${identityHash}`;
    knownIds.add(id);
    if (hasEmail && authEmails.has(email)) {
      // Do not duplicate central Auth accounts, but still look up an older
      // imported ban for the same email so a migrated account cannot bypass it.
      skippedExistingAuth += 1;
      continue;
    }
    const createdValue = String(raw.createdAt ?? raw.created_at ?? "");
    const parsedCreated = createdValue ? new Date(createdValue) : null;
    const createdAt = parsedCreated && Number.isFinite(parsedCreated.getTime())
      ? parsedCreated.toISOString()
      : null;

    unique.set(id, {
      id,
      display_name: name,
      account_type: accountType,
      identity_hash: identityHash,
      created_at: createdAt,
      imported_by: authData.user.id,
      last_seen_at: new Date().toISOString(),
    });
  }

  // Always check the current signed-in identity too. This lets an old imported
  // email/name ban apply even when this browser no longer has the old local record.
  if (authData.user.email) {
    const currentEmailHash = await sha256(authData.user.email.trim().toLowerCase());
    knownIds.add(`legacy-email-${currentEmailHash}`);
  }
  const currentPlayerName = String(authData.user.user_metadata?.player_name ?? "")
    .trim().replace(/\s+/g, " ").toLowerCase();
  if (currentPlayerName) {
    const currentNameHash = await sha256(currentPlayerName);
    knownIds.add(`legacy-profile-${currentNameHash}`);
    knownIds.add(`legacy-guest-${currentNameHash}`);
  }

  const rows = Array.from(unique.values());
  if (rows.length) {
    const { error } = await admin.from("legacy_player_accounts")
      .upsert(rows, { onConflict: "id" });
    if (error) return respond({ error: "LEGACY_IMPORT_FAILED", detail: error.message }, 500);
  }

  const ids = Array.from(knownIds);
  let imported = [];
  if (ids.length) {
    const { data, error } = await admin.from("legacy_player_accounts")
      .select("id, display_name, account_type, identity_hash, created_at, banned_until")
      .in("id", ids);
    if (error) return respond({ error: "LEGACY_IMPORT_VERIFY_FAILED" }, 500);
    imported = data ?? [];
  }

  const activeBans = imported.filter((row) =>
    row.banned_until && new Date(row.banned_until).getTime() > Date.now()
  );
  const currentEmailHash = authData.user.email
    ? await sha256(authData.user.email.trim().toLowerCase())
    : "";
  const currentName = String(authData.user.user_metadata?.player_name ?? "")
    .trim().replace(/\s+/g, " ").toLowerCase();
  const currentBan = authData.user.app_metadata?.role === "admin" ? null : activeBans.find((row) =>
    (row.account_type === "legacy_email" && currentEmailHash && row.identity_hash === currentEmailHash) ||
    (row.account_type !== "legacy_email" && currentName &&
      String(row.display_name).trim().replace(/\s+/g, " ").toLowerCase() === currentName)
  );

  return respond({
    ok: true,
    received: body.accounts.length,
    imported: rows.length,
    skippedExistingAuth,
    blocked: !!currentBan,
    banned: activeBans.map((row) => ({
      id: row.id,
      name: row.display_name,
      accountType: row.account_type,
      bannedUntil: row.banned_until,
    })),
  });
});
