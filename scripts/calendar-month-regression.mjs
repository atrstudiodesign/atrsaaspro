import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const source = await readFile(new URL("../frontend/src/lib/calendar-month.js", import.meta.url), "utf8");
const { calendarMonth } = await import("data:text/javascript;base64," + Buffer.from(source).toString("base64"));
const key = (date) => date.getFullYear() + "-" + String(date.getMonth()+1).padStart(2,"0");
const cases = [
  [new Date(2026, 9, 31), [-5,-4,-3,-2,-1,0], ["2026-05","2026-06","2026-07","2026-08","2026-09","2026-10"]],
  [new Date(2026, 9, 31), [0,1,2], ["2026-10","2026-11","2026-12"]],
  [new Date(2026, 11, 31), [0,1,2], ["2026-12","2027-01","2027-02"]],
  [new Date(2024, 1, 29), [-1,0,1], ["2024-01","2024-02","2024-03"]],
  [new Date(2026, 0, 31), [0,1,2], ["2026-01","2026-02","2026-03"]],
];
for (const [reference, offsets, expected] of cases) {
  const original = reference.getTime();
  const months = offsets.map(offset => calendarMonth(reference, offset));
  assert.deepEqual(months.map(key), expected);
  assert.ok(months.every(date => date.getDate() === 1));
  assert.equal(reference.getTime(), original);
}
console.log("5 month-sequence regressions passed (month end, leap year, year rollover).");
