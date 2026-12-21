// Shared row validation for the Excel import (used in the browser preview and on the server).
export type ImportRow = { name: string; department: string; mobile: string; email: string };
export type RowIssue = { row: number; message: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function cleanRow(r: Partial<ImportRow>): ImportRow {
  return {
    name: String(r.name ?? "").trim(),
    department: String(r.department ?? "").trim(),
    mobile: String(r.mobile ?? "").trim(),
    email: String(r.email ?? "").trim().toLowerCase(),
  };
}

export function validateRows(rows: ImportRow[]): RowIssue[] {
  const issues: RowIssue[] = [];
  const seen = new Map<string, number>();
  rows.forEach((r, i) => {
    const n = i + 2; // spreadsheet row number (row 1 = headers)
    if (!r.name) issues.push({ row: n, message: "Name is missing" });
    if (!r.department) issues.push({ row: n, message: "Department is missing" });
    if (!r.email) issues.push({ row: n, message: "Personal Email is missing" });
    else if (!EMAIL_RE.test(r.email)) issues.push({ row: n, message: `Invalid email "${r.email}"` });
    else if (seen.has(r.email)) issues.push({ row: n, message: `Duplicate email (same as row ${seen.get(r.email)})` });
    else seen.set(r.email, n);
  });
  if (rows.length < 3) issues.push({ row: 0, message: "At least 3 participants are needed" });
  return issues;
}
