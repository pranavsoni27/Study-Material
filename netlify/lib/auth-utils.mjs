import { createClient } from "@supabase/supabase-js";

const BUILT_IN_ADMIN_EMAILS = new Set([
  "pranavsoni2702@gmail.com",
  "parassoni2429y@gmail.com",
]);

export class HttpError extends Error {
  constructor(message, status = 400, code = "") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function jsonResponse(body, status = 200) {
  return Response.json(body, { status });
}

export function getServiceClient() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new HttpError("Account services are not configured on the server.", 503, "AUTH_NOT_CONFIGURED");
  }
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function getPublicClient() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new HttpError("Account services are not configured on the server.", 503, "AUTH_NOT_CONFIGURED");
  }
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function sessionIdFromToken(token, userId) {
  try {
    const claims = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
    if (claims.sub !== userId || typeof claims.session_id !== "string") return "";
    return claims.session_id;
  } catch {
    return "";
  }
}

export async function authenticateRequest(request, { requireActiveDevice = false } = {}) {
  const authorization = request.headers.get("authorization") || "";
  const token = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) throw new HttpError("Sign in to continue.", 401, "AUTH_REQUIRED");

  const authClient = getPublicClient();
  const { data, error } = await authClient.auth.getUser(token);
  if (error || !data.user) throw new HttpError("Your sign-in has expired. Please sign in again.", 401, "AUTH_INVALID");

  const sessionId = sessionIdFromToken(token, data.user.id);
  if (!sessionId) throw new HttpError("The account session could not be verified.", 401, "SESSION_INVALID");
  if (!data.user.email_confirmed_at) {
    throw new HttpError("Verify your email address before using this account.", 403, "EMAIL_UNVERIFIED");
  }

  const serviceClient = getServiceClient();
  if (requireActiveDevice) {
    const { data: device, error: deviceError } = await serviceClient
      .from("account_devices")
      .select("session_id")
      .eq("user_id", data.user.id)
      .eq("session_id", sessionId)
      .gt("expires_at", new Date().toISOString())
      .maybeSingle();
    if (deviceError) throw new HttpError("Could not verify this device. Check the Supabase schema setup.", 503, "DEVICE_CHECK_FAILED");
    if (!device) throw new HttpError("This device session expired. Sign in again to continue.", 401, "SESSION_EXPIRED");
  }

  return { user: data.user, sessionId, serviceClient };
}

export async function isAdminEmail(email, serviceClient) {
  const normalizedEmail = String(email || "").trim().toLowerCase();
  const configuredAdmins = (process.env.ADMIN_EMAILS || "")
    .split(/[;,]/)
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  if (BUILT_IN_ADMIN_EMAILS.has(normalizedEmail) || configuredAdmins.includes(normalizedEmail)) return true;

  const { data, error } = await serviceClient
    .from("admin_allowlist")
    .select("email")
    .eq("email", normalizedEmail)
    .maybeSingle();
  if (error) throw new HttpError("Could not check admin access. Check the Supabase schema setup.", 503, "ADMIN_CHECK_FAILED");
  return Boolean(data);
}

export async function handleAuthError(error) {
  if (error instanceof HttpError) {
    return jsonResponse({ error: error.message, code: error.code }, error.status);
  }
  console.error("Account function failed.", error);
  return jsonResponse({ error: "The account service could not complete this request." }, 500);
}
