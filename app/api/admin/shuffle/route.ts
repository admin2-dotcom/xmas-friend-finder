import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/supabase";
import { generateAssignments, validatePairs } from "@/lib/shuffle";

export async function POST() {
  const denied = await requireAdmin();
  if (denied) return denied;

  const { data: people, error } = await db().from("participants").select("id,department");
  if (error) return Response.json({ error: error.message }, { status: 500 });
  if (!people || people.length < 3) {
    return Response.json({ error: "Upload at least 3 participants first." }, { status: 400 });
  }

  const { pairs, sameDepartmentPairs } = generateAssignments(people);
  const invalid = validatePairs(pairs);
  if (invalid) return Response.json({ error: invalid }, { status: 500 });

  const { error: saveErr } = await db().rpc("replace_assignments", { rows: pairs });
  if (saveErr) return Response.json({ error: saveErr.message }, { status: 500 });

  return Response.json({ ok: true, count: pairs.length, sameDepartmentPairs });
}
