import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/supabase";

export async function POST() {
  const denied = await requireAdmin();
  if (denied) return denied;
  const { error } = await db().rpc("replace_participants", { rows: [] });
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ ok: true });
}
