import { NextRequest, NextResponse } from "next/server";
import { getPool, isDbConfigured } from "@/lib/db";

export async function GET(req: NextRequest) {
  if (!isDbConfigured()) {
    return NextResponse.json({ connected: false });
  }

  const start = req.nextUrl.searchParams.get("start") || "2026-01-01";
  const end = req.nextUrl.searchParams.get("end") || "2026-12-31";

  try {
    const pool = getPool();
    const res = await pool.query(
      `
      WITH
        wd AS (
          SELECT greatest(count(*)::int, 1) AS working_days
          FROM generate_series($1::date, $2::date, interval '1 day') g(d)
          WHERE extract(isodow FROM g.d) <= 5
            AND NOT EXISTS (SELECT FROM meeting.holiday h WHERE h.day = g.d::date)
        ),
        e_all AS (
          SELECT * FROM bridge.all_events WHERE day BETWEEN $1::date AND $2::date
        ),
        e_ok AS (
          SELECT * FROM e_all WHERE state IN ('approved', 'done')
        ),
        room_util AS (
          SELECT r.code::text AS code,
                 r.title::text AS name,
                 r.accent_color AS color,
                 coalesce(sum(e.hours), 0)::numeric(10,2) AS hours,
                 least(100, round(coalesce(sum(e.hours), 0) * 100.0 / (wd.working_days * r.daily_hours), 1))::float AS rate
          FROM meeting.room r
          CROSS JOIN wd
          LEFT JOIN e_ok e ON e.room = r.code
          WHERE r.enabled
          GROUP BY r.code, r.title, r.accent_color, r.daily_hours, wd.working_days
        )
      SELECT jsonb_build_object(
        'totalBookings', (SELECT count(DISTINCT ref)::int FROM e_all),
        'overallUtilization', coalesce((SELECT round(avg(rate)::numeric, 1)::float FROM room_util), 0),
        'trendAll', (
          SELECT coalesce(jsonb_agg(jsonb_build_object('label', to_char(day, 'DD/MM'), 'value', cnt) ORDER BY day), '[]'::jsonb)
          FROM (SELECT day, count(*)::int AS cnt FROM e_all GROUP BY day) t
        ),
        'trendConfirmed', (
          SELECT coalesce(jsonb_agg(jsonb_build_object('label', to_char(day, 'DD/MM'), 'value', cnt) ORDER BY day), '[]'::jsonb)
          FROM (SELECT day, count(*)::int AS cnt FROM e_ok GROUP BY day) t
        ),
        'roomRates', (
          SELECT coalesce(jsonb_agg(jsonb_build_object('name', name, 'rate', rate, 'color', color) ORDER BY rate DESC, name), '[]'::jsonb)
          FROM room_util
        )
      ) AS payload
      `,
      [start, end]
    );

    return NextResponse.json({ connected: true, data: res.rows[0].payload });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load report";
    return NextResponse.json({ connected: false, error: message }, { status: 500 });
  }
}
