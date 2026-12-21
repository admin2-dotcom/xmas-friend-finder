import { describe, it, expect } from "vitest";
import { generateAssignments, validatePairs, planReassign, Person } from "./shuffle";

function people(depts: Record<string, number>): Person[] {
  const out: Person[] = [];
  for (const [d, n] of Object.entries(depts)) for (let i = 0; i < n; i++) out.push({ id: `${d}-${i}`, department: d });
  return out;
}

function checkHardRules(ps: Person[], pairs: { giver_id: string; receiver_id: string }[]) {
  expect(pairs.length).toBe(ps.length);
  expect(validatePairs(pairs)).toBeNull();
  expect(new Set(pairs.map((p) => p.giver_id)).size).toBe(ps.length);
  expect(new Set(pairs.map((p) => p.receiver_id)).size).toBe(ps.length);
}

describe("generateAssignments", () => {
  it("rejects fewer than 3 people", () => {
    expect(() => generateAssignments(people({ A: 2 }))).toThrow();
  });

  it("works with exactly 3 people (no self, no mutual)", () => {
    for (let i = 0; i < 200; i++) {
      const ps = people({ A: 1, B: 1, C: 1 });
      checkHardRules(ps, generateAssignments(ps).pairs);
    }
  });

  it("never assigns self or mutual pairs across many random runs", () => {
    for (let i = 0; i < 300; i++) {
      const ps = people({ HR: 1 + (i % 4), IT: 2 + (i % 7), Sales: i % 5, Ops: 1 });
      if (ps.length < 3) continue;
      checkHardRules(ps, generateAssignments(ps, { attempts: 200 }).pairs);
    }
  });

  it("avoids same-department pairs when possible", () => {
    for (let i = 0; i < 50; i++) {
      const ps = people({ HR: 5, IT: 12, Sales: 8, Finance: 4, Ops: 6 });
      expect(generateAssignments(ps).sameDepartmentPairs).toBe(0);
    }
  });

  it("finds a zero-conflict cycle even when one department is exactly half", () => {
    const ps = people({ IT: 10, HR: 4, Sales: 6 });
    expect(generateAssignments(ps).sameDepartmentPairs).toBe(0);
  });

  it("reaches the minimum possible conflicts when one department dominates", () => {
    // 10 IT, 4 others -> at least 10 - 4 = 6 IT->IT links are unavoidable
    const ps = people({ IT: 10, HR: 2, Sales: 2 });
    expect(generateAssignments(ps).sameDepartmentPairs).toBe(6);
  });

  it("handles everyone in one department (still no self/mutual)", () => {
    const ps = people({ IT: 7 });
    const r = generateAssignments(ps);
    checkHardRules(ps, r.pairs);
    expect(r.sameDepartmentPairs).toBe(7);
  });

  it("treats department names case-insensitively", () => {
    const ps: Person[] = [
      { id: "1", department: "IT" }, { id: "2", department: "it " }, { id: "3", department: "HR" }, { id: "4", department: "hr" },
    ];
    expect(generateAssignments(ps).sameDepartmentPairs).toBe(0);
  });

  it("scales to 2000 people quickly", () => {
    const ps = people({ A: 600, B: 500, C: 400, D: 300, E: 200 });
    const t = Date.now();
    const r = generateAssignments(ps);
    checkHardRules(ps, r.pairs);
    expect(r.sameDepartmentPairs).toBe(0);
    expect(Date.now() - t).toBeLessThan(5000);
  });
});

describe("planReassign", () => {
  const cycle = (ids: string[]) => ids.map((id, i) => ({ giver_id: id, receiver_id: ids[(i + 1) % ids.length] }));

  it("swaps receivers and keeps a valid set", () => {
    const pairs = cycle(["a", "b", "c", "d", "e", "f"]); // a>b b>c c>d d>e e>f f>a
    const r = planReassign(pairs, "a", "e");
    expect("error" in r).toBe(false);
    if (!("error" in r)) {
      expect(validatePairs(r.pairs)).toBeNull();
      expect(r.pairs.find((p) => p.giver_id === "a")!.receiver_id).toBe("e");
      expect(r.pairs.find((p) => p.giver_id === "d")!.receiver_id).toBe("b");
    }
  });

  it("blocks a change that would make two people get each other", () => {
    const pairs = cycle(["a", "b", "c", "d", "e"]);
    // a -> d forces c -> b, and b already gives to c
    expect("error" in planReassign(pairs, "a", "d")).toBe(true);
  });

  it("blocks a change that creates a mutual pair", () => {
    const pairs = cycle(["a", "b", "c", "d"]); // a>b b>c c>d d>a
    // a -> d would make c -> b and a <-> d mutual (d>a)
    const r = planReassign(pairs, "a", "d");
    expect("error" in r).toBe(true);
  });

  it("blocks self-assignment", () => {
    const pairs = cycle(["a", "b", "c", "d"]);
    expect("error" in planReassign(pairs, "a", "a")).toBe(true);
  });
});
