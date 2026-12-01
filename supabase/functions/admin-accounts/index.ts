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

  let body: { action?: string; userId?: string };
  try { body = await req.json(); } catch { return respond({ error: "INVALID_JSON" }, 400); }

  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  if (body.action === "list") {
    const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (error) return respond({ error: "COULD_NOT_LIST_ACCOUNTS" }, 500);
    const users = data.users.map((u) => ({
      id: u.id,
      email: u.email ?? "",
      name: String(u.user_metadata?.player_name ?? "PLAYER").slice(0, 20),
      createdAt: u.created_at,
      lastSignInAt: u.last_sign_in_at ?? null,
      bannedUntil: u.banned_until ?? null,
    }));
    return respond({ users });
  }

  if ((body.action === "ban" || body.action === "unban") && typeof body.userId === "string") {
    const userId = body.userId.trim();
    if (!/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(userId)) return respond({ error: "INVALID_USER_ID" }, 400);
    if (userId === authData.user.id) return respond({ error: "CANNOT_BAN_SELF" }, 400);
    const update = body.action === "ban" ? { ban_duration: "876000h" } : { ban_duration: "none" };
    const { error } = await admin.auth.admin.updateUserById(userId, update);
    if (error) return respond({ error: "ACCOUNT_ACTION_FAILED" }, 400);
    return respond({ ok: true, action: body.action });
  }

  return respond({ error: "UNKNOWN_ACTION" }, 400);
});
