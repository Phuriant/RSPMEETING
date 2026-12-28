export interface CalendarEvent {
  id: string;
  title: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string;   // HH:MM
  status: "Approved" | "Pending" | "Rejected";
  color: string;
}

export interface WeekEventSegment {
  event: CalendarEvent;
  colStart: number; // 1..7 (Monday = 1)
  colSpan: number;  // 1..7
  lane: number;     // 0-based vertical slot
}

export function formatIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function isoToDMY(iso: string): string {
  const [y, m, d] = iso.split("-");
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

export function parseDMYToIso(input: string): string | null {
  const match = input.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const candidate = new Date(year, month - 1, day);
  if (
    candidate.getFullYear() !== year ||
    candidate.getMonth() !== month - 1 ||
    candidate.getDate() !== day
  ) {
    return null;
  }
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * Returns a Monday-first grid of weeks (each week is 7 Date objects)
 * covering the requested month.
 */
export function buildMondayFirstMonthGrid(year: number, monthIndex: number): Date[][] {
  const firstOfMonth = new Date(year, monthIndex, 1);
  const lastOfMonth = new Date(year, monthIndex + 1, 0);

  // Convert JS Sunday=0..Saturday=6 into Monday=0..Sunday=6
  const startOffset = (firstOfMonth.getDay() + 6) % 7;
  const gridStart = new Date(year, monthIndex, 1 - startOffset);

  const endOffset = (7 - ((lastOfMonth.getDay() + 6) % 7) - 1 + 7) % 7;
  const totalDays = startOffset + lastOfMonth.getDate() + endOffset;
  const weekCount = Math.ceil(totalDays / 7);

  const weeks: Date[][] = [];
  for (let w = 0; w < weekCount; w++) {
    const row: Date[] = [];
    for (let d = 0; d < 7; d++) {
      row.push(new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + w * 7 + d));
    }
    weeks.push(row);
  }
  return weeks;
}

/**
 * Packs multi-day events intersecting a 7-day Monday-first week row
 * into non-overlapping horizontal lanes.
 */
export function layoutWeekEvents(weekDates: Date[], events: CalendarEvent[]): WeekEventSegment[] {
  const weekStart = formatIsoDate(weekDates[0]);
  const weekEnd = formatIsoDate(weekDates[6]);

  const visible = events
    .filter((ev) => ev.status !== "Rejected" && ev.startDate <= weekEnd && ev.endDate >= weekStart)
    .map((ev) => {
      const clampedStart = ev.startDate < weekStart ? weekStart : ev.startDate;
      const clampedEnd = ev.endDate > weekEnd ? weekEnd : ev.endDate;
      const startIdx = weekDates.findIndex((d) => formatIsoDate(d) === clampedStart);
      const endIdx = weekDates.findIndex((d) => formatIsoDate(d) === clampedEnd);
      return {
        event: ev,
        colStart: Math.max(0, startIdx) + 1,
        colSpan: Math.max(1, endIdx - startIdx + 1),
      };
    })
    .sort((a, b) => a.colStart - b.colStart || b.colSpan - a.colSpan);

  const laneEndCol: number[] = [];
  const placed: WeekEventSegment[] = [];

  for (const seg of visible) {
    let lane = laneEndCol.findIndex((lastEnd) => lastEnd < seg.colStart);
    if (lane === -1) {
      lane = laneEndCol.length;
      laneEndCol.push(0);
    }
    laneEndCol[lane] = seg.colStart + seg.colSpan - 1;
    placed.push({ ...seg, lane });
  }

  return placed;
}
