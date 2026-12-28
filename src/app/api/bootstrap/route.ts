import { NextResponse } from "next/server";
import { getPool, isDbConfigured } from "@/lib/db";

function toUiStatus(state: string): "Approved" | "Pending" | "Rejected" {
  if (state === "approved" || state === "done") return "Approved";
  if (state === "rejected" || state === "cancelled") return "Rejected";
  return "Pending";
}

export async function GET() {
  if (!isDbConfigured()) {
    return NextResponse.json({ connected: false, reason: "DATABASE_URL not set" });
  }

  try {
    const pool = getPool();
    const [roomsRes, layoutsRes, assetsRes, holidaysRes, bookingsRes, usersRes] = await Promise.all([
      pool.query(`
        SELECT code AS id, title AS name, coalesce(floor, '') AS floor,
               coalesce(room_number, '') AS "roomNumber", capacity,
               accent_color AS accent, coalesce(description, '') AS description
        FROM meeting.room
        WHERE enabled = true
        ORDER BY code
      `),
      pool.query(`
        SELECT room_code AS "roomId", style, seats
        FROM meeting.layout
        ORDER BY room_code, style
      `),
      pool.query(`
        SELECT tag, title
        FROM meeting.asset
        WHERE enabled = true
        ORDER BY title
      `),
      pool.query(`
        SELECT to_char(day, 'YYYY-MM-DD') AS day, name
        FROM meeting.holiday
        ORDER BY day
      `),
      pool.query(`
        SELECT j.id,
               s.room_code AS "roomId",
               j.title,
               to_char(s.starts AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD') AS "startDate",
               to_char(s.ends AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD') AS "endDate",
               to_char(s.starts AT TIME ZONE 'Asia/Bangkok', 'HH24:MI') AS "startTime",
               to_char(s.ends AT TIME ZONE 'Asia/Bangkok', 'HH24:MI') AS "endTime",
               j.state,
               r.accent_color AS color,
               s.people AS participants,
               coalesce(j.coordinator_name, j.requester) AS coordinator,
               coalesce(j.coordinator_phone, '') AS telephone,
               s.purpose AS "usedFor",
               coalesce(j.department, '') AS department,
               coalesce(j.organization_name, '') AS organization,
               coalesce(s.style, '') AS "tableStyle",
               coalesce(j.notes, '') AS other,
               coalesce(
                 (SELECT array_agg(a.title ORDER BY a.title)
                  FROM meeting.assignment m
                  JOIN meeting.asset a ON a.tag = m.tag
                  WHERE m.slot_id = s.id AND NOT m.released),
                 ARRAY[]::text[]
               ) AS equipment
        FROM meeting.job j
        JOIN meeting.slot s ON s.job_id = j.id
        JOIN meeting.room r ON r.code = s.room_code
        ORDER BY s.starts DESC
      `),
      pool.query(`
        SELECT id, full_name AS name, role, status, email, avatar_color AS "avatarColor"
        FROM meeting.app_user
        ORDER BY created_at DESC, full_name
      `),
    ]);

    const holidays: Record<string, string> = {};
    for (const row of holidaysRes.rows) {
      holidays[row.day] = row.name;
    }

    const bookings = bookingsRes.rows.map((row) => ({
      ...row,
      status: toUiStatus(row.state),
    }));

    return NextResponse.json({
      connected: true,
      rooms: roomsRes.rows,
      layouts: layoutsRes.rows,
      assets: assetsRes.rows,
      holidays,
      bookings,
      users: usersRes.rows,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Database query failed";
    return NextResponse.json({ connected: false, error: message }, { status: 500 });
  }
}
