// ใช้: npx tsx --test src/lib/research/config.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanBackground, cleanResearchProps, researchSectionFor, susBand, susScore, SUS_ITEMS, RESEARCH_EVENTS } from "./config";

test("susScore matches the standard SUS formula (and the DB function)", () => {
  assert.equal(susScore([5, 1, 5, 1, 5, 1, 5, 1, 5, 1]), 100);
  assert.equal(susScore([1, 5, 1, 5, 1, 5, 1, 5, 1, 5]), 0);
  assert.equal(susScore([3, 3, 3, 3, 3, 3, 3, 3, 3, 3]), 50);
  assert.equal(susScore([4, 2, 4, 2, 4, 2, 4, 2, 4, 2]), 75);
  assert.equal(susScore([4, 2, 4]), null);
  assert.equal(susScore([0, 2, 4, 2, 4, 2, 4, 2, 4, 2]), null);
  assert.equal(SUS_ITEMS.length, 10);
  assert.equal(susBand(68), "ใช้ได้ (สูงกว่าค่าเฉลี่ย)");
  assert.equal(susBand(40), "ต้องปรับปรุง");
});

test("props: only allowed keys, short safe strings, bounded integers", () => {
  const out = cleanResearchProps({
    section: "Classroom",
    game: "quiz <script>",
    count: 12.6,
    sec: 999999,
    ...({ name: "สมชาย", email: "x@y.z" } as object),
  });
  assert.deepEqual(out, { section: "classroom", game: "quizscript", count: 13, sec: 100000 });
  assert.deepEqual(cleanResearchProps(undefined), {});
});

test("background: only listed options survive", () => {
  assert.deepEqual(cleanBackground({ role: "homeroom", level: "university", region: "north" }), { role: "homeroom", region: "north" });
});

test("section = registry menu id (no ids or query in the result)", () => {
  assert.equal(researchSectionFor("/dashboard"), "today");
  assert.equal(researchSectionFor("/dashboard/classroom?room=abc-123"), "classroom");
  assert.equal(researchSectionFor("/somewhere/else"), "other");
});

test("event names fit the DB pattern", () => {
  for (const name of Object.keys(RESEARCH_EVENTS)) assert.match(name, /^[a-z][a-z0-9_]{1,39}$/);
});
