// Secret Santa assignment logic.
//
// Rules:
//  (a) nobody gets themselves
//  (b) no mutual pairs (if A gets B, B must not get A)
//  (c) avoid same-department pairs where possible (soft rule)
//
// We build ONE single cycle A -> B -> C -> ... -> A. With 3+ people a single
// cycle can never contain a self-pair or a mutual pair, so (a) and (b) are
// guaranteed. We then search many random cycles for the fewest same-department
// links (c).

export type Person = { id: string; department: string };
export type Pair = { giver_id: string; receiver_id: string };

const norm = (d: string) => d.trim().toLowerCase();

function shuffleInPlace<T>(arr: T[], rand: () => number): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Number of links in the cycle where giver and receiver share a department. */
export function cycleScore(order: Person[]): number {
  let s = 0;
  for (let i = 0; i < order.length; i++) {
    if (norm(order[i].department) === norm(order[(i + 1) % order.length].department)) s++;
  }
  return s;
}

/** Greedy build: next person comes from a different department than the last,
 *  preferring the department with most people left (strict) or any (loose). */
function greedyCycle(people: Person[], rand: () => number, strict: boolean): Person[] {
  const groups = new Map<string, Person[]>();
  for (const p of people) {
    const k = norm(p.department);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(p);
  }
  for (const g of groups.values()) shuffleInPlace(g, rand);

  const order: Person[] = [];
  let last: string | null = null;
  while (order.length < people.length) {
    let keys = [...groups.keys()].filter((k) => groups.get(k)!.length > 0);
    const others = keys.filter((k) => k !== last);
    if (others.length) keys = others;
    let pick: string;
    if (strict) {
      const max = Math.max(...keys.map((k) => groups.get(k)!.length));
      const best = keys.filter((k) => groups.get(k)!.length === max);
      pick = best[Math.floor(rand() * best.length)];
    } else {
      pick = keys[Math.floor(rand() * keys.length)];
    }
    order.push(groups.get(pick)!.pop()!);
    last = pick;
  }
  return order;
}

/** Hill-climb: swap two random positions if it doesn't make the score worse. */
function improve(order: Person[], rand: () => number, iterations: number): Person[] {
  let best = order.slice();
  let bestScore = cycleScore(best);
  for (let i = 0; i < iterations && bestScore > 0; i++) {
    const a = Math.floor(rand() * best.length);
    const b = Math.floor(rand() * best.length);
    if (a === b) continue;
    const next = best.slice();
    [next[a], next[b]] = [next[b], next[a]];
    const s = cycleScore(next);
    if (s <= bestScore) {
      best = next;
      bestScore = s;
    }
  }
  return best;
}

export function generateAssignments(
  people: Person[],
  opts: { attempts?: number; rand?: () => number } = {}
): { pairs: Pair[]; sameDepartmentPairs: number } {
  if (people.length < 3) {
    throw new Error("At least 3 participants are needed (with 2, they would get each other).");
  }
  const rand = opts.rand ?? Math.random;
  const attempts = opts.attempts ?? 3000;

  let best: Person[] = shuffleInPlace(people.slice(), rand);
  let bestScore = cycleScore(best);

  for (let i = 0; i < attempts && bestScore > 0; i++) {
    const mode = i % 3;
    const candidate =
      mode === 0
        ? shuffleInPlace(people.slice(), rand)
        : greedyCycle(people, rand, mode === 1);
    const s = cycleScore(candidate);
    if (s < bestScore) {
      best = candidate;
      bestScore = s;
    }
  }
  if (bestScore > 0) {
    best = improve(best, rand, 20000);
    bestScore = cycleScore(best);
  }

  const pairs = best.map((p, i) => ({
    giver_id: p.id,
    receiver_id: best[(i + 1) % best.length].id,
  }));
  return { pairs, sameDepartmentPairs: bestScore };
}

/** Checks a full set of pairs for the hard rules. Returns an error message or null. */
export function validatePairs(pairs: Pair[]): string | null {
  const givers = new Set<string>();
  const receivers = new Set<string>();
  const map = new Map<string, string>();
  for (const p of pairs) {
    if (p.giver_id === p.receiver_id) return "Someone would be assigned to themselves.";
    if (givers.has(p.giver_id)) return "Someone would be giving to two people.";
    if (receivers.has(p.receiver_id)) return "Someone would receive from two people.";
    givers.add(p.giver_id);
    receivers.add(p.receiver_id);
    map.set(p.giver_id, p.receiver_id);
  }
  for (const [g, r] of map) {
    if (map.get(r) === g) return "Two people would be assigned to each other.";
  }
  return null;
}

/**
 * Reassign `giverId` to `newReceiverId`. Whoever currently has `newReceiverId`
 * takes the giver's old receiver, so everyone still gives to exactly one person.
 */
export function planReassign(
  pairs: Pair[],
  giverId: string,
  newReceiverId: string
): { pairs: Pair[]; changed: [Pair, Pair] } | { error: string } {
  const mine = pairs.find((p) => p.giver_id === giverId);
  const theirs = pairs.find((p) => p.receiver_id === newReceiverId);
  if (!mine || !theirs) return { error: "Assignment not found. Try refreshing." };
  if (mine.receiver_id === newReceiverId) return { error: "That is already the assigned friend." };
  if (giverId === newReceiverId) return { error: "A person cannot be assigned to themselves." };

  const a: Pair = { giver_id: giverId, receiver_id: newReceiverId };
  const b: Pair = { giver_id: theirs.giver_id, receiver_id: mine.receiver_id };
  const next = pairs.map((p) =>
    p.giver_id === a.giver_id ? a : p.giver_id === b.giver_id ? b : p
  );
  const err = validatePairs(next);
  if (err) return { error: `Not allowed: ${err}` };
  return { pairs: next, changed: [a, b] };
}
