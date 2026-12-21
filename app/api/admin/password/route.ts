import { requireAdmin, checkCredentials, setPassword } from "@/lib/auth";

export async function POST(req: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  const { currentPassword, newPassword } = await req.json().catch(() => ({}));
  if (typeof currentPassword !== "string" || typeof newPassword !== "string") {
    return Response.json({ error: "Fill in both fields" }, { status: 400 });
  }
  if (newPassword.length < 8) {
    return Response.json({ error: "New password must be at least 8 characters" }, { status: 400 });
  }
  const user = process.env.ADMIN_USERNAME || "admin";
  if (!(await checkCredentials(user, currentPassword))) {
    return Response.json({ error: "Current password is wrong" }, { status: 400 });
  }
  await setPassword(newPassword);
  return Response.json({ ok: true });
}
