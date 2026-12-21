import { db } from "@/lib/supabase";
import { rateLimit } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`reveal:${ip}`, 10, 60_000)) {
    return Response.json({ error: "Too many tries. Please wait a minute." }, { status: 429 });
  }

  const { email } = await req.json().catch(() => ({}));
  const clean = typeof email === "string" ? email.trim().toLowerCase() : "";
  if (!clean) return Response.json({ error: "Please enter your email." }, { status: 400 });

  const { data: me } = await db()
    .from("participants")
    .select("id,name")
    .eq("email", clean)
    .maybeSingle();
  if (!me) {
    return Response.json(
      { error: "Email not found. Use the personal email you gave HR, or contact the organiser." },
      { status: 404 }
    );
  }

  const { data: a } = await db()
    .from("assignments")
    .select("receiver_id,revealed_at")
    .eq("giver_id", me.id)
    .maybeSingle();
  if (!a) {
    return Response.json(
      { error: "Friends haven't been assigned yet. Please check back soon!" },
      { status: 409 }
    );
  }

  const { data: friend } = await db()
    .from("participants")
    .select("name,department")
    .eq("id", a.receiver_id)
    .single();

  if (!a.revealed_at) {
    await db().from("assignments").update({ revealed_at: new Date().toISOString() }).eq("giver_id", me.id);
  }

  return Response.json({ you: me.name, friend });
}
