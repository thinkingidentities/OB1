// TWC-7104: a saved memory must be findable by the seat that wrote it, by its exact
// title, and by its ID.
import assert from "node:assert/strict";
import { authorFilter, belowCutoffNote, entityFilter, literalPattern, mergeMatches } from "./readback.ts";

const SEATS = new Map([["ember", "Ember"], ["codex trace", "Codex"]]);
const row = (id: string, similarity?: number) => ({ id, content: id, metadata: {}, created_at: "2026-12-16", similarity });

Deno.test("seat name exactly as whoami returns it resolves to the stored spelling", () => {
  assert.equal(entityFilter("ember", SEATS), "Ember");
  assert.equal(entityFilter("  EMBER ", SEATS), "Ember");
  assert.equal(entityFilter("Codex  Trace", SEATS), "Codex");
});
Deno.test("an unknown entity is passed through unchanged", () => {
  assert.equal(entityFilter("Radar", SEATS), "Radar");
});
Deno.test("author filter matches the lower-case captured_by stamp", () => {
  assert.deepEqual(authorFilter("Ember "), { captured_by: "ember" });
});
Deno.test("literal pattern escapes wildcards so a title matches as written", () => {
  assert.equal(literalPattern(" 50%_a\\b "), "%50\\%\\_a\\\\b%");
  assert.equal(literalPattern("   "), null);
});
Deno.test("an exact title ranks first even when its similarity is below the cutoff", () => {
  const out = mergeMatches([row("title")], [row("other", 0.62)], 10);
  assert.deepEqual(out.map((r) => [r.id, r.exact]), [["title", true], ["other", false]]);
});
Deno.test("a row found both ways appears once and keeps its similarity", () => {
  const out = mergeMatches([row("a")], [row("b", 0.7), row("a", 0.6)], 10);
  assert.deepEqual(out.map((r) => [r.id, r.similarity]), [["a", 0.6], ["b", 0.7]]);
});
Deno.test("the limit holds after merging", () => {
  assert.equal(mergeMatches([row("a"), row("b")], [row("c", 0.9)], 2).length, 2);
});
Deno.test("a miss names the closest match instead of implying nothing exists", () => {
  const note = belowCutoffNote("q", 0.5, row("abc", 0.437));
  assert.match(note, /43\.7%/);
  assert.match(note, /abc/);
  assert.match(note, /not proof/);
});
Deno.test("an empty store still says so plainly", () => {
  assert.equal(belowCutoffNote("q", 0.5, undefined), 'No thoughts found matching "q".');
});
