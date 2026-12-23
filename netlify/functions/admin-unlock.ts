import {
  createAdminToken,
  jsonResponse,
  verifyAdminCode,
} from "./_lib/auth.ts";

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  let body: { code?: string };
  try {
    body = (await req.json()) as { code?: string };
  } catch {
    return jsonResponse({ error: "Invalid request body" }, 400);
  }

  const code = typeof body.code === "string" ? body.code : "";
  if (!code.trim()) {
    return jsonResponse({ error: "Passcode is required" }, 400);
  }

  const verification = verifyAdminCode(code);
  if (!verification.configured) {
    return jsonResponse(
      { error: "ADMIN_CODE environment variable is not configured on the server." },
      500
    );
  }

  if (!verification.ok) {
    return jsonResponse({ error: "Invalid administrator code." }, 401);
  }

  const session = createAdminToken();
  return jsonResponse({
    ok: true,
    token: session.token,
    expiresAt: session.expiresAt,
  });
}
