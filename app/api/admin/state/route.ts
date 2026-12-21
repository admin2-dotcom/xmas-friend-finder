import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;

  const [p, a] = await Promise.all([
    db().from("participants").select("id,name,department,mobile,email").order("name"),
    db().from("assignments").select("giver_id,receiver_id,revealed_at"),
  ]);
  if (p.error || a.error) {
    return Response.json({ error: (p.error || a.error)!.message }, { status: 500 });
  }
  return Response.json({ participants: p.data, assignments: a.data });
}
