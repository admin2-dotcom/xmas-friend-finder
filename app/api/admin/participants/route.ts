import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/supabase";
import { cleanRow, validateRows, ImportRow } from "@/lib/validate";

export async function POST(req: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  const body = await req.json().catch(() => null);
  if (!body || !Array.isArray(body.rows)) {
    return Response.json({ error: "No rows received" }, { status: 400 });
  }
  if (body.rows.length > 5000) {
    return Response.json({ error: "Too many rows (max 5000)" }, { status: 400 });
  }
  const rows: ImportRow[] = body.rows.map(cleanRow);
  const issues = validateRows(rows);
  if (issues.length) {
    return Response.json({ error: "Fix the errors in the sheet first", issues }, { status: 400 });
  }
  const { error } = await db().rpc("replace_participants", { rows });
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ ok: true, count: rows.length });
}
