"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { readSheet } from "read-excel-file/browser";
import writeXlsxFile from "write-excel-file/browser";
import { cleanRow, validateRows, ImportRow, RowIssue } from "@/lib/validate";
import { planReassign } from "@/lib/shuffle";

type Participant = { id: string; name: string; department: string; mobile: string; email: string };
type Assignment = { giver_id: string; receiver_id: string; revealed_at: string | null };

// ---------- Excel / CSV parsing ----------
const HEADER_MAP: Record<string, keyof ImportRow> = {
  name: "name", employeename: "name", fullname: "name", staffname: "name",
  department: "department", dept: "department", departmentname: "department",
  mobile: "mobile", mobilenumber: "mobile", mobileno: "mobile", phone: "mobile", phonenumber: "mobile", contactnumber: "mobile",
  personalemail: "email", email: "email", emailid: "email", personalemailid: "email", mail: "email", emailaddress: "email",
};
const key = (h: unknown) => String(h ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

async function readFile(file: File): Promise<{ rows: ImportRow[]; missing: string[] }> {
  let grid: unknown[][];
  if (file.name.toLowerCase().endsWith(".csv")) grid = parseCsv(await file.text());
  else grid = (await readSheet(file)) as unknown[][];
  grid = grid.filter((r) => r.some((c) => String(c ?? "").trim() !== ""));
  if (!grid.length) return { rows: [], missing: ["Name", "Department", "Mobile Number", "Personal Email"] };

  const cols: Partial<Record<keyof ImportRow, number>> = {};
  grid[0].forEach((h, i) => {
    const f = HEADER_MAP[key(h)];
    if (f && cols[f] === undefined) cols[f] = i;
  });
  const labels: Record<keyof ImportRow, string> = { name: "Name", department: "Department", mobile: "Mobile Number", email: "Personal Email" };
  const missing = (Object.keys(labels) as (keyof ImportRow)[]).filter((k) => k !== "mobile" && cols[k] === undefined).map((k) => labels[k]);

  const rows = grid.slice(1).map((r) =>
    cleanRow({
      name: cols.name !== undefined ? String(r[cols.name] ?? "") : "",
      department: cols.department !== undefined ? String(r[cols.department] ?? "") : "",
      mobile: cols.mobile !== undefined ? String(r[cols.mobile] ?? "") : "",
      email: cols.email !== undefined ? String(r[cols.email] ?? "") : "",
    })
  );
  return { rows, missing };
}

async function api(path: string, body?: unknown) {
  const res = await fetch(path, {
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) { window.location.href = "/admin/login"; throw new Error("Session expired"); }
  if (!res.ok) throw Object.assign(new Error(data.error || "Request failed"), { data });
  return data;
}

export default function Dashboard({ baseUrl }: { baseUrl: string }) {
  const router = useRouter();
  const [people, setPeople] = useState<Participant[]>([]);
  const [pairs, setPairs] = useState<Assignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ msg: string; bad?: boolean } | null>(null);

  // upload
  const [preview, setPreview] = useState<ImportRow[] | null>(null);
  const [issues, setIssues] = useState<RowIssue[]>([]);
  const [fileName, setFileName] = useState("");
  const [busy, setBusy] = useState(false);

  // share
  const [link, setLink] = useState("");
  const [qr, setQr] = useState("");

  // table
  const [search, setSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [newReceiver, setNewReceiver] = useState("");

  // password
  const [pw, setPw] = useState({ current: "", next: "" });

  const notify = (msg: string, bad = false) => {
    setToast({ msg, bad });
    setTimeout(() => setToast(null), 5000);
  };

  const load = useCallback(async () => {
    try {
      const d = await api("/api/admin/state");
      setPeople(d.participants);
      setPairs(d.assignments);
    } catch (e) {
      notify((e as Error).message, true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const url = `${(baseUrl || window.location.origin).replace(/\/$/, "")}/reveal`;
    setLink(url);
    QRCode.toDataURL(url, { width: 512, margin: 2, color: { dark: "#7a0e1c", light: "#ffffff" } }).then(setQr);
  }, [baseUrl]);

  const byId = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
  const departments = useMemo(() => [...new Set(people.map((p) => p.department))].sort(), [people]);
  const sameDept = (a: Assignment) =>
    byId.get(a.giver_id)?.department.trim().toLowerCase() === byId.get(a.receiver_id)?.department.trim().toLowerCase();

  const rows = useMemo(() => {
    const s = search.trim().toLowerCase();
    return pairs
      .map((a) => ({ a, g: byId.get(a.giver_id), r: byId.get(a.receiver_id) }))
      .filter((x) => x.g && x.r)
      .filter((x) => !deptFilter || x.g!.department === deptFilter || x.r!.department === deptFilter)
      .filter((x) => !s || [x.g!.name, x.r!.name, x.g!.email, x.r!.email, x.g!.department, x.r!.department].some((v) => v.toLowerCase().includes(s)))
      .sort((x, y) => x.g!.name.localeCompare(y.g!.name));
  }, [pairs, byId, search, deptFilter]);

  const revealed = pairs.filter((p) => p.revealed_at).length;
  const sameCount = pairs.filter(sameDept).length;

  // ---------- actions ----------
  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setFileName(file.name);
    try {
      const { rows, missing } = await readFile(file);
      if (missing.length) {
        setPreview(null);
        setIssues([]);
        return notify(`Missing column(s): ${missing.join(", ")}. Download the template to see the format.`, true);
      }
      setPreview(rows);
      setIssues(validateRows(rows));
    } catch {
      notify("Could not read that file. Use .xlsx or .csv.", true);
    }
  }

  async function confirmImport() {
    if (!preview) return;
    if (people.length && !confirm("This replaces ALL current participants and clears all assignments. Continue?")) return;
    setBusy(true);
    try {
      const d = await api("/api/admin/participants", { rows: preview });
      notify(`Imported ${d.count} participants 🎉 Now click "Shuffle & Assign".`);
      setPreview(null);
      await load();
    } catch (e) {
      const err = e as Error & { data?: { issues?: RowIssue[] } };
      if (err.data?.issues) setIssues(err.data.issues);
      notify(err.message, true);
    } finally {
      setBusy(false);
    }
  }

  async function shuffle() {
    if (pairs.length && !confirm("Re-shuffle EVERYONE? Existing assignments will be replaced (including ones already revealed).")) return;
    setBusy(true);
    try {
      const d = await api("/api/admin/shuffle", {});
      notify(
        d.sameDepartmentPairs === 0
          ? `Assigned ${d.count} people. No same-department pairs 🎄`
          : `Assigned ${d.count} people. ${d.sameDepartmentPairs} same-department pair(s) could not be avoided.`
      );
      await load();
    } catch (e) {
      notify((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  }

  async function saveReassign(giverId: string) {
    if (!newReceiver) return;
    setBusy(true);
    try {
      const d = await api("/api/admin/reassign", { giverId, newReceiverId: newReceiver });
      const names = (d.changedGivers as string[]).map((id) => byId.get(id)?.name).join(" and ");
      notify(`Updated. ${names} now have new friends. Let them know if they had already looked.`);
      setEditing(null);
      setNewReceiver("");
      await load();
    } catch (e) {
      notify((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  }

  async function exportXlsx() {
    const header = ["Giver", "Giver Department", "Giver Email", "Giver Mobile", "Friend", "Friend Department", "Same Department", "Revealed"]
      .map((value) => ({ value, fontWeight: "bold" as const }));
    const data = rows.map(({ a, g, r }) => [
      { value: g!.name }, { value: g!.department }, { value: g!.email }, { value: g!.mobile },
      { value: r!.name }, { value: r!.department },
      { value: sameDept(a) ? "Yes" : "No" },
      { value: a.revealed_at ? new Date(a.revealed_at).toLocaleString() : "No" },
    ]);
    await writeXlsxFile([header, ...data], { columns: header.map(() => ({ width: 22 })) }).toFile("xmas-friend-assignments.xlsx");
  }

  async function downloadTemplate() {
    const header = ["Name", "Department", "Mobile Number", "Personal Email"].map((value) => ({ value, fontWeight: "bold" as const }));
    const sample = [
      ["Asha Menon", "HR", "9876543210", "asha.menon@gmail.com"],
      ["Rahul Verma", "Finance", "9876500011", "rahul.v@gmail.com"],
      ["Priya Nair", "IT", "9845012345", "priya.nair@yahoo.com"],
      ["Karthik Raj", "Sales", "9900112233", "karthik.raj@outlook.com"],
    ].map((r) => r.map((value) => ({ value })));
    await writeXlsxFile([header, ...sample], { columns: header.map(() => ({ width: 26 })) }).toFile("xmas-friend-template.xlsx");
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api("/api/admin/password", { currentPassword: pw.current, newPassword: pw.next });
      setPw({ current: "", next: "" });
      notify("Password changed ✅");
    } catch (err) {
      notify((err as Error).message, true);
    }
  }

  async function resetAll() {
    if (!confirm("Delete ALL participants and assignments? This cannot be undone.")) return;
    if (prompt('Type RESET to confirm') !== "RESET") return;
    try {
      await api("/api/admin/reset", {});
      notify("Event reset.");
      await load();
    } catch (e) {
      notify((e as Error).message, true);
    }
  }

  async function logout() {
    await fetch("/api/admin/logout", { method: "POST" });
    router.replace("/admin/login");
  }

  if (loading) return <main className="admin-bg center"><p>Loading…</p></main>;

  return (
    <main className="admin-bg">
      <header className="admin-header">
        <h1><img src="/logo.avif" alt="Go Kite Tours" className="brand-logo-sm" /> 🎄 Xmas Friend Finder <span className="muted">Admin</span></h1>
        <button className="btn btn-ghost" onClick={logout}>Log out</button>
      </header>

      <div className="stats">
        <div className="stat"><b>{people.length}</b><span>Participants</span></div>
        <div className="stat"><b>{pairs.length}</b><span>Assigned</span></div>
        <div className="stat"><b>{revealed}</b><span>Revealed</span></div>
        <div className="stat"><b>{pairs.length - revealed}</b><span>Not yet seen</span></div>
        <div className="stat"><b>{sameCount}</b><span>Same-dept pairs</span></div>
      </div>

      <div className="grid">
        <section className="card">
          <h2>1. Upload staff list</h2>
          <p className="muted small">Excel (.xlsx) or CSV with columns: <b>Name, Department, Mobile Number, Personal Email</b></p>
          <div className="row">
            <label className="btn btn-green">
              📤 Choose file
              <input type="file" accept=".xlsx,.csv" onChange={onFile} hidden />
            </label>
            <button className="btn btn-ghost" onClick={downloadTemplate}>⬇ Download template</button>
          </div>
          {preview && (
            <div className="preview">
              <p><b>{fileName}</b>: {preview.length} rows</p>
              {issues.length > 0 && (
                <ul className="issues">
                  {issues.slice(0, 30).map((i, k) => <li key={k}>{i.row ? `Row ${i.row}: ` : ""}{i.message}</li>)}
                  {issues.length > 30 && <li>…and {issues.length - 30} more</li>}
                </ul>
              )}
              <div className="table-wrap small-table">
                <table>
                  <thead><tr><th>#</th><th>Name</th><th>Department</th><th>Mobile</th><th>Email</th></tr></thead>
                  <tbody>
                    {preview.slice(0, 50).map((r, i) => {
                      const bad = issues.some((x) => x.row === i + 2);
                      return (
                        <tr key={i} className={bad ? "bad" : ""}>
                          <td>{i + 2}</td><td>{r.name}</td><td>{r.department}</td><td>{r.mobile}</td><td>{r.email}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {preview.length > 50 && <p className="muted small">Showing first 50 rows.</p>}
              <div className="row">
                <button className="btn btn-red" disabled={busy || issues.length > 0} onClick={confirmImport}>
                  ✅ Import {preview.length} participants
                </button>
                <button className="btn btn-ghost" onClick={() => setPreview(null)}>Cancel</button>
              </div>
            </div>
          )}
        </section>

        <section className="card">
          <h2>2. Shuffle &amp; assign</h2>
          <p className="muted small">
            Nobody gets themselves, no two people get each other, and same-department pairs are avoided wherever possible.
          </p>
          <button className="btn btn-red btn-lg" disabled={busy || people.length < 3} onClick={shuffle}>
            🎲 {pairs.length ? "Re-shuffle everyone" : "Shuffle & Assign"}
          </button>
          {people.length < 3 && <p className="muted small">Upload at least 3 participants first.</p>}
        </section>

        <section className="card">
          <h2>3. Share with staff</h2>
          <div className="share">
            {qr && <img src={qr} alt="QR code for the reveal page" className="qr" />}
            <div className="stack">
              <input readOnly value={link} onFocus={(e) => e.target.select()} />
              <div className="row">
                <button className="btn btn-green" onClick={() => { navigator.clipboard.writeText(link); notify("Link copied"); }}>📋 Copy link</button>
                <a className="btn btn-ghost" href={qr} download="xmas-friend-qr.png">⬇ Download QR</a>
              </div>
              {!baseUrl && <p className="muted small">Tip: set NEXT_PUBLIC_BASE_URL in Vercel so the QR always uses your public address.</p>}
            </div>
          </div>
        </section>
      </div>

      <section className="card">
        <div className="row between">
          <h2>Assignments</h2>
          <div className="row">
            <input placeholder="Search name, email, dept…" value={search} onChange={(e) => setSearch(e.target.value)} />
            <select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)}>
              <option value="">All departments</option>
              {departments.map((d) => <option key={d}>{d}</option>)}
            </select>
            <button className="btn btn-ghost" disabled={!rows.length} onClick={exportXlsx}>⬇ Export Excel</button>
          </div>
        </div>
        {pairs.length === 0 ? (
          <p className="muted">No assignments yet.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Giver</th><th></th><th>Friend (receiver)</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {rows.map(({ a, g, r }) => (
                  <tr key={a.giver_id}>
                    <td><b>{g!.name}</b><div className="muted small">{g!.department}</div></td>
                    <td>🎁➜</td>
                    <td>
                      {editing === a.giver_id ? (
                        <select value={newReceiver} onChange={(e) => setNewReceiver(e.target.value)} autoFocus>
                          <option value="">Choose new friend…</option>
                          {people
                            .filter((p) => p.id !== g!.id && p.id !== r!.id)
                            .filter((p) => !("error" in planReassign(pairs, g!.id, p.id)))
                            .map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name} ({p.department}){p.department.trim().toLowerCase() === g!.department.trim().toLowerCase() ? " ⚠ same dept" : ""}
                              </option>
                            ))}
                        </select>
                      ) : (
                        <>
                          <b>{r!.name}</b><div className="muted small">{r!.department}</div>
                        </>
                      )}
                    </td>
                    <td>
                      {sameDept(a) && <span className="badge warn">Same dept</span>}
                      {a.revealed_at ? <span className="badge ok">Revealed</span> : <span className="badge">Not seen</span>}
                    </td>
                    <td className="nowrap">
                      {editing === a.giver_id ? (
                        <>
                          <button className="btn btn-red btn-sm" disabled={!newReceiver || busy} onClick={() => saveReassign(a.giver_id)}>Save</button>
                          <button className="btn btn-ghost btn-sm" onClick={() => { setEditing(null); setNewReceiver(""); }}>Cancel</button>
                        </>
                      ) : (
                        <button className="btn btn-ghost btn-sm" onClick={() => { setEditing(a.giver_id); setNewReceiver(""); }}>Reassign</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="muted small">
          Reassigning swaps friends between two givers, so everyone still has exactly one friend. Changes that would
          give someone themselves or create a mutual pair are blocked.
        </p>
      </section>

      <div className="grid">
        <section className="card">
          <h2>Change admin password</h2>
          <form className="stack" onSubmit={changePassword}>
            <input type="password" placeholder="Current password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} autoComplete="current-password" />
            <input type="password" placeholder="New password (min 8 chars)" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} autoComplete="new-password" />
            <button className="btn btn-green">Update password</button>
          </form>
        </section>
        <section className="card danger">
          <h2>Danger zone</h2>
          <p className="muted small">Deletes all participants and assignments.</p>
          <button className="btn btn-red" onClick={resetAll}>🗑 Reset event</button>
        </section>
      </div>

      {toast && <div className={`toast ${toast.bad ? "bad" : ""}`}>{toast.msg}</div>}
    </main>
  );
}
