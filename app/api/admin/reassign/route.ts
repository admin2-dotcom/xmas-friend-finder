import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/supabase";
import { planReassign } from "@/lib/shuffle";

export async function POST(req: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  const { giverId, newReceiverId } = await req.json().catch(() => ({}));
  if (typeof giverId !== "string" || typeof newReceiverId !== "string") {
    return Response.json({ error: "Missing giver or receiver" }, { status: 400 });
  }

  const { data: pairs, error } = await db().from("assignments").select("giver_id,receiver_id");
  if (error) return Response.json({ error: error.message }, { status: 500 });

  const plan = planReassign(pairs ?? [], giverId, newReceiverId);
  if ("error" in plan) return Response.json({ error: plan.error }, { status: 400 });

  const [a, b] = plan.changed;
  const { error: swapErr } = await db().rpc("swap_assignments", {
    g1: a.giver_id,
    r1: a.receiver_id,
    g2: b.giver_id,
    r2: b.receiver_id,
  });
  if (swapErr) return Response.json({ error: swapErr.message }, { status: 500 });

  return Response.json({ ok: true, changedGivers: [a.giver_id, b.giver_id] });
}
