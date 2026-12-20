import {
  authenticateRequest,
  handleAuthError,
  isAdminEmail,
  jsonResponse,
} from "../lib/auth-utils.mjs";

const DEVICE_ID_PATTERN = /^[a-f0-9-]{16,100}$/i;

export default async function deviceSession(request) {
  if (request.method !== "POST") {
    return jsonResponse({ error: "Use POST to manage this device session." }, 405);
  }

  try {
    let body;
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ error: "The device request body is invalid." }, 400);
    }
    const action = body?.action;
    const deviceId = body?.deviceId;
    if (!["register", "touch", "logout"].includes(action)) {
      return jsonResponse({ error: "Unsupported device-session action." }, 400);
    }
    if (action !== "logout" && (typeof deviceId !== "string" || !DEVICE_ID_PATTERN.test(deviceId))) {
      return jsonResponse({ error: "A valid browser device ID is required." }, 400);
    }

    const { user, sessionId, serviceClient } = await authenticateRequest(request);
    const { data, error } = await serviceClient.rpc("manage_account_device", {
      p_user_id: user.id,
      p_session_id: sessionId,
      p_device_id: deviceId || "",
      p_action: action,
    });
    if (error) {
      console.error("Could not update the account device registry.", error);
      return jsonResponse({
        error: "Could not verify this device. Run supabase/schema.sql and check the server environment.",
        code: "DEVICE_REGISTRY_UNAVAILABLE",
      }, 503);
    }
    if (!data?.allowed) {
      const code = data?.code || "DEVICE_SESSION_DENIED";
      if (code === "DEVICE_LIMIT") {
        return jsonResponse({
          error: "This account is already active on two devices. Sign out from an older device first, then try again.",
          code,
        }, 409);
      }
      if (code === "SESSION_EXPIRED") {
        return jsonResponse({
          error: "Your 30-day sign-in expired. Sign in again to continue.",
          code,
        }, 401);
      }
      return jsonResponse({ error: "This device session was not authorized.", code }, 401);
    }

    if (action === "logout") return jsonResponse({ allowed: true });

    const isAdmin = await isAdminEmail(user.email, serviceClient);
    return jsonResponse({ allowed: true, isAdmin, expiresAt: data.expiresAt });
  } catch (error) {
    return handleAuthError(error);
  }
}
