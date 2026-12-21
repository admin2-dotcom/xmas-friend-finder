import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import { db } from "./supabase";

export const COOKIE = "xff_admin";
const DEFAULT_USERNAME = "admin";

function secret() {
  const s = process.env.JWT_SECRET;
  if (!s || s.length < 32) {
    throw new Error("JWT_SECRET must be set to a random string of at least 32 characters.");
  }
  return new TextEncoder().encode(s);
}

export async function createSession(): Promise<string> {
  return new SignJWT({ role: "admin" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("12h")
    .sign(secret());
}

export async function isAdmin(): Promise<boolean> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, secret());
    return payload.role === "admin";
  } catch {
    return false;
  }
}

/** Use at the top of every admin API route. Returns a 401 Response if not logged in. */
export async function requireAdmin(): Promise<Response | null> {
  if (await isAdmin()) return null;
  return Response.json({ error: "Not logged in" }, { status: 401 });
}

/** Checks login. A password changed in the admin panel (stored hashed) overrides the environment password. */
export async function checkCredentials(username: string, password: string): Promise<boolean> {
  const expectedUser = process.env.ADMIN_USERNAME || DEFAULT_USERNAME;
  if (username !== expectedUser) return false;

  const { data } = await db().from("settings").select("value").eq("key", "admin_password_hash").maybeSingle();
  if (data?.value) return bcrypt.compare(password, data.value);

  const expectedPass = process.env.ADMIN_PASSWORD;
  if (!expectedPass) {
    throw new Error("ADMIN_PASSWORD must be set before the first admin login.");
  }
  return password === expectedPass;
}

export async function setPassword(newPassword: string) {
  const hash = await bcrypt.hash(newPassword, 10);
  const { error } = await db()
    .from("settings")
    .upsert({ key: "admin_password_hash", value: hash });
  if (error) throw new Error(error.message);
}
