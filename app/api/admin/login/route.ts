import { cookies } from "next/headers";
import { checkCredentials, createSession, COOKIE } from "@/lib/auth";
import { rateLimit } from "@/lib/rateLimit";

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`login:${ip}`, 8, 60_000)) {
    return Response.json({ error: "Too many attempts. Wait a minute and try again." }, { status: 429 });
  }
  const { username, password } = await req.json().catch(() => ({}));
  if (typeof username !== "string" || typeof password !== "string") {
    return Response.json({ error: "Enter username and password" }, { status: 400 });
  }
  if (!(await checkCredentials(username.trim(), password))) {
    return Response.json({ error: "Wrong username or password" }, { status: 401 });
  }
  (await cookies()).set(COOKIE, await createSession(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
  return Response.json({ ok: true });
}
