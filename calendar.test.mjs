import assert from "node:assert/strict";
import {
  buildMondayFirstMonthGrid,
  formatIsoDate,
  isoToDMY,
  parseDMYToIso,
  layoutWeekEvents,
} from "./src/lib/calendar.ts";

// 1. DD/MM/YYYY parsing and formatting
assert.equal(parseDMYToIso("16/01/2026"), "2026-01-16");
assert.equal(parseDMYToIso("31/02/2026"), null, "Invalid calendar date must be rejected");
assert.equal(parseDMYToIso("2026-01-16"), null, "Non-DMY format must be rejected");
assert.equal(isoToDMY("2026-01-01"), "01/01/2026");

// 2. Monday-first grid for Jan 2026 (Jan 1, 2026 is Thursday -> index 3)
const janWeeks = buildMondayFirstMonthGrid(2026, 0);
assert.equal(janWeeks[0].length, 7);
assert.equal(janWeeks[0][0].getDay(), 1, "First column must be Monday");
assert.equal(formatIsoDate(janWeeks[0][3]), "2026-01-01", "Jan 1 2026 must sit in Thursday column");

// 3. Multi-day event spanning & non-overlapping lanes
const segments = layoutWeekEvents(janWeeks[1], [
  {
    id: "e1",
    title: "Kickoff",
    startDate: "2026-01-05",
    endDate: "2026-01-07",
    startTime: "09:00",
    endTime: "12:00",
    status: "Approved",
    color: "#2563EB",
  },
  {
    id: "e2",
    title: "Overlap",
    startDate: "2026-01-06",
    endDate: "2026-01-08",
    startTime: "10:00",
    endTime: "11:00",
    status: "Pending",
    color: "#D97706",
  },
]);
assert.equal(segments.length, 2);
assert.equal(segments[0].colStart, 1);
assert.equal(segments[0].colSpan, 3);
assert.equal(segments[0].lane, 0);
assert.equal(segments[1].lane, 1, "Overlapping multi-day event must stack in next lane");

console.log("All calendar & date self-checks passed.");
