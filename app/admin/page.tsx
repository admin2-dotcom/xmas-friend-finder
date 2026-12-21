import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/auth";
import Dashboard from "./Dashboard";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  if (!(await isAdmin())) redirect("/admin/login");
  return <Dashboard baseUrl={process.env.NEXT_PUBLIC_BASE_URL || ""} />;
}
