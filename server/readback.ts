// Read-back helpers shared by both TW entrypoints (TWC-7104).
//
// A cognate trusts a saved memory once it can read it back. These helpers make that
// work for the three lookups a writer naturally tries: the seat name whoami reports,
// the exact title, and the ID the capture returned.

export interface ThoughtRow {
  id: string;
  content: string;
  metadata: Record<string, unknown>;
  created_at: string;
  similarity?: number;
}
export type RankedThought = ThoughtRow & { exact: boolean };

// Columns every read needs, so each result can carry its ID.
export const THOUGHT_COLUMNS = "id, content, metadata, created_at";

// Entities are stored in one canonical spelling ("Ember"), while whoami and captured_by
// use lower case ("ember"). Resolve what the caller typed the way capture does.
export function entityFilter(value: string, aliases: Map<string, string>): string {
  const typed = value.trim().replace(/\s+/g, " ");
  return aliases.get(typed.toLowerCase()) ?? typed;
}

// Who saved it. The seat filter is different: it matches seats the text mentions.
export function authorFilter(seat: string): { captured_by: string } {
  return { captured_by: seat.trim().toLowerCase() };
}

// An ILIKE pattern that matches the query as written, or null when there is nothing to match.
export function literalPattern(query: string): string | null {
  const text = query.trim();
  return text ? `%${text.replace(/[\\%_]/g, "\\$&")}%` : null;
}

// Exact-text matches first, then matches by meaning, each row once.
export function mergeMatches(literal: ThoughtRow[], semantic: ThoughtRow[], limit: number): RankedThought[] {
  const similarity = new Map(semantic.map((r) => [r.id, r.similarity]));
  const exactIds = new Set(literal.map((r) => r.id));
  return [
    ...literal.map((r) => ({ ...r, similarity: r.similarity ?? similarity.get(r.id), exact: true })),
    ...semantic.filter((r) => !exactIds.has(r.id)).map((r) => ({ ...r, exact: false })),
  ].slice(0, limit);
}

// Inside the result header's parentheses, so existing text parsers still split on it.
export function matchLabel(r: RankedThought): string {
  const score = r.similarity === undefined ? null : `${(r.similarity * 100).toFixed(1)}% match`;
  return [r.exact ? "exact text" : null, score, `id ${r.id}`].filter(Boolean).join(", ");
}

// An empty result must not read as "it was never saved".
export function belowCutoffNote(query: string, threshold: number, closest: ThoughtRow | undefined): string {
  const none = `No thoughts found matching "${query}".`;
  if (closest?.similarity === undefined) return none;
  return `${none} The closest by meaning is id ${closest.id} at ${(closest.similarity * 100).toFixed(1)}%, ` +
    `below the ${(threshold * 100).toFixed(0)}% cutoff. This is not proof that a thought is missing: ` +
    `lower threshold, use get_thought with its ID, or use list_thoughts with captured_by.`;
}
