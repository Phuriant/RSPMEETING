import { NextRequest, NextResponse } from "next/server";
import { isDbConfigured, withTx } from "@/lib/db";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "DATABASE_URL is not configured" }, { status: 503 });
  }

  try {
    const { id } = await context.params;
    const body = await req.json();
    const status = body?.status as "Approved" | "Rejected";
    const reason = typeof body?.reason === "string" ? body.reason.trim() : null;

    if (status !== "Approved" && status !== "Rejected") {
      return NextResponse.json({ error: "สถานะไม่ถูกต้อง" }, { status: 400 });
    }

    const result = await withTx(async (client) => {
      const check = await client.query(
        `SELECT state FROM meeting.job WHERE id = $1 FOR UPDATE`,
        [id]
      );
      if (check.rows.length === 0) {
        return { code: 404 as const, error: "ไม่พบรายการจองนี้" };
      }
      if (check.rows[0].state !== "pending") {
        return { code: 409 as const, error: "รายการนี้ถูกดำเนินการไปแล้ว" };
      }

      if (status === "Approved") {
        await client.query(`UPDATE meeting.job SET state = 'approved' WHERE id = $1`, [id]);
      } else {
        await client.query(
          `UPDATE meeting.assignment SET released = true WHERE slot_id IN (SELECT id FROM meeting.slot WHERE job_id = $1)`,
          [id]
        );
        await client.query(`UPDATE meeting.slot SET released = true WHERE job_id = $1`, [id]);
        await client.query(
          `UPDATE meeting.job SET state = 'rejected', reject_reason = $2 WHERE id = $1`,
          [id, reason || null]
        );
      }

      return { code: 200 as const, id, status };
    });

    if (result.code !== 200) {
      return NextResponse.json({ error: result.error }, { status: result.code });
    }
    return NextResponse.json({ id: result.id, status: result.status });
  } catch (err) {
    const message = err instanceof Error ? err.message : "ไม่สามารถอัปเดตสถานะการจองได้";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
