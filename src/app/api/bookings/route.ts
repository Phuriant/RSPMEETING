import { NextRequest, NextResponse } from "next/server";
import { isDbConfigured, withTx } from "@/lib/db";

export async function POST(req: NextRequest) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "DATABASE_URL is not configured" }, { status: 503 });
  }

  try {
    const body = await req.json();
    const {
      roomId,
      title,
      participants,
      coordinator,
      telephone,
      usedFor,
      department,
      organization,
      startDate, // YYYY-MM-DD
      endDate,   // YYYY-MM-DD
      startTime, // HH:MM
      endTime,   // HH:MM
      equipment = [],
      tableStyle,
      other,
    } = body;

    if (!roomId || !title || !participants || !coordinator || !startDate || !endDate) {
      return NextResponse.json({ error: "Missing required booking fields" }, { status: 400 });
    }

    const startsTs = `${startDate}T${startTime || "09:00"}:00+07:00`;
    const endsTs = `${endDate}T${endTime || "11:00"}:00+07:00`;
    const orgName = (organization && String(organization).trim()) || "MeetSpace HQ";
    const coordName = String(coordinator).trim();
    const coordPhone = (telephone && String(telephone).trim()) || null;

    const created = await withTx(async (client) => {
      // 1. Find or create customer
      const custRes = await client.query(
        `SELECT id FROM meeting.customer WHERE company = $1 LIMIT 1`,
        [orgName]
      );
      let customerId: string;
      if (custRes.rows.length > 0) {
        customerId = custRes.rows[0].id;
      } else {
        const insCust = await client.query(
          `INSERT INTO meeting.customer(company) VALUES ($1) RETURNING id`,
          [orgName]
        );
        customerId = insCust.rows[0].id;
      }

      // 2. Find or create contact
      const contactRes = await client.query(
        `SELECT id FROM meeting.contact WHERE customer_id = $1 AND person = $2 LIMIT 1`,
        [customerId, coordName]
      );
      let contactId: string;
      if (contactRes.rows.length > 0) {
        contactId = contactRes.rows[0].id;
      } else {
        const insContact = await client.query(
          `INSERT INTO meeting.contact(customer_id, person, phone) VALUES ($1, $2, $3) RETURNING id`,
          [customerId, coordName, coordPhone]
        );
        contactId = insContact.rows[0].id;
      }

      // 3. Resolve valid layout style for room (fallback to first available layout)
      const layoutRes = await client.query(
        `SELECT style FROM meeting.layout WHERE room_code = $1 ORDER BY (style = $2) DESC, seats DESC LIMIT 1`,
        [roomId, tableStyle || "Boardroom"]
      );
      if (layoutRes.rows.length === 0) {
        throw new Error(`No table layout configured for room ${roomId}`);
      }
      const resolvedStyle = layoutRes.rows[0].style;

      // 4. Insert job
      const ref = `WEB-${Date.now()}`;
      const jobRes = await client.query(
        `INSERT INTO meeting.job(
           ref, customer_id, contact_id, title, department, requester,
           coordinator_name, coordinator_phone, organization_name, notes, state
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'pending')
         RETURNING id`,
        [
          ref,
          customerId,
          contactId,
          String(title).trim(),
          department || "Operations",
          coordName,
          coordName,
          coordPhone,
          orgName,
          other ? String(other).trim() : null,
        ]
      );
      const jobId: string = jobRes.rows[0].id;

      // 5. Insert slot (btree_gist prevents overlapping bookings automatically)
      const slotRes = await client.query(
        `INSERT INTO meeting.slot(job_id, room_code, style, people, purpose, starts, ends, occupied)
         VALUES ($1, $2, $3, $4, $5, $6::timestamptz, $7::timestamptz, tstzrange($6::timestamptz, $7::timestamptz, '[)'))
         RETURNING id`,
        [jobId, roomId, resolvedStyle, Number(participants), usedFor || "Internal Meeting", startsTs, endsTs]
      );
      const slotId: string = slotRes.rows[0].id;

      // 6. Assign selected equipment (by tag or title)
      if (Array.isArray(equipment) && equipment.length > 0) {
        const assetRes = await client.query(
          `SELECT tag FROM meeting.asset WHERE enabled = true AND (tag = ANY($1::text[]) OR title = ANY($1::text[]))`,
          [equipment]
        );
        for (const row of assetRes.rows) {
          await client.query(
            `INSERT INTO meeting.assignment(slot_id, tag, occupied)
             VALUES ($1, $2, tstzrange($3::timestamptz, $4::timestamptz, '[)'))`,
            [slotId, row.tag, startsTs, endsTs]
          );
        }
      }

      const roomRes = await client.query(
        `SELECT accent_color FROM meeting.room WHERE code = $1`,
        [roomId]
      );

      return {
        id: jobId,
        roomId,
        title: String(title).trim(),
        startDate,
        endDate,
        startTime: startTime || "09:00",
        endTime: endTime || "11:00",
        status: "Pending" as const,
        color: roomRes.rows[0]?.accent_color ?? "#2563EB",
        participants: Number(participants),
        coordinator: coordName,
        telephone: coordPhone || "-",
        usedFor: usedFor || "Internal Meeting",
        department: department || "Operations",
        organization: orgName,
        equipment,
        tableStyle: resolvedStyle,
        other: other ? String(other).trim() : "",
      };
    });

    return NextResponse.json({ booking: created }, { status: 201 });
  } catch (err: unknown) {
    const pgErr = err as { code?: string; message?: string };
    if (pgErr?.code === "23P01") {
      return NextResponse.json(
        { error: "ช่วงเวลานี้มีการจองห้องหรืออุปกรณ์ซ้อนทับอยู่แล้ว" },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: pgErr?.message || "Failed to save booking" },
      { status: 500 }
    );
  }
}
