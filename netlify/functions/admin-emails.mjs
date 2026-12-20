import {
  authenticateRequest,
  handleAuthError,
  isAdminEmail,
  jsonResponse,
} from "../lib/auth-utils.mjs";

const BUILT_IN_ADMIN_EMAILS = new Set([
  "pranavsoni2702@gmail.com",
  "parassoni2429y@gmail.com",
]);

function configuredAdmins() {
  return (process.env.ADMIN_EMAILS || "")
    .split(/[;,]/)
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
}

export default async function adminEmails(request) {
  if (request.method !== "POST") {
    return jsonResponse({ error: "Use POST to manage trusted account emails." }, 405);
  }

  try {
    const { user, serviceClient } = await authenticateRequest(request, { requireActiveDevice: true });
    if (!(await isAdminEmail(user.email, serviceClient))) {
      return jsonResponse({ error: "Admin access is required for this action." }, 403);
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ error: "The trusted-email request body is invalid." }, 400);
    }
    const action = body?.action;
    if (action === "list") {
      const { data, error } = await serviceClient
        .from("admin_allowlist")
        .select("email, created_at")
        .order("email");
      if (error) throw error;
      const fixedEmails = new Set([...BUILT_IN_ADMIN_EMAILS, ...configuredAdmins()]);
      const emails = new Map(
        [...fixedEmails, ...(data || []).map((item) => item.email)]
          .map((email) => [email.toLowerCase(), { email: email.toLowerCase(), fixed: fixedEmails.has(email.toLowerCase()) }]),
      );
      return jsonResponse({ emails: [...emails.values()].sort((a, b) => a.email.localeCompare(b.email)) });
    }

    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      return jsonResponse({ error: "Enter a valid email address." }, 400);
    }

    if (action === "add") {
      const { error } = await serviceClient.from("admin_allowlist").insert({ email, added_by: user.id });
      if (error?.code === "23505") return jsonResponse({ error: "That email is already trusted." }, 409);
      if (error) throw error;
      return jsonResponse({ email });
    }

    if (action === "remove") {
      if (BUILT_IN_ADMIN_EMAILS.has(email) || configuredAdmins().includes(email)) {
        return jsonResponse({ error: "A configured admin cannot be removed here." }, 400);
      }
      const { error } = await serviceClient.from("admin_allowlist").delete().eq("email", email);
      if (error) throw error;
      return jsonResponse({ email });
    }

    return jsonResponse({ error: "Choose list, add, or remove." }, 400);
  } catch (error) {
    return handleAuthError(error);
  }
}
