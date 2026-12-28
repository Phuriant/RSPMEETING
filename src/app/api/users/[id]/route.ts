import { NextRequest, NextResponse } from "next/server";
import { getPool, isDbConfigured } from "@/lib/db";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "DATABASE_URL is not configured" }, { status: 503 });
  }

  try {
    const { id } = await context.params;
    const { name, email, role, status } = await req.json();
    const res = await getPool().query(
      `UPDATE meeting.app_user
       SET full_name = coalesce(nullif(btrim($2), ''), full_name),
           email = coalesce(nullif(lower(btrim($3)), ''), email),
           role = coalesce($4, role),
           status = coalesce($5, status),
           updated_at = now()
       WHERE id = $1
       RETURNING id, full_name AS name, role, status, email, avatar_color AS "avatarColor"`,
      [id, name ?? null, email ?? null, role ?? null, status ?? null]
    );
    if (res.rows.length === 0) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }
    return NextResponse.json({ user: res.rows[0] });
  } catch (err: unknown) {
    const pgErr = err as { code?: string; message?: string };
    if (pgErr?.code === "23505") {
      return NextResponse.json({ error: "อีเมลนี้มีอยู่ในระบบแล้ว" }, { status: 409 });
    }
    return NextResponse.json({ error: pgErr?.message || "Failed to update user" }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "DATABASE_URL is not configured" }, { status: 503 });
  }

  try {
    const { id } = await context.params;
    const res = await getPool().query(`DELETE FROM meeting.app_user WHERE id = $1`, [id]);
    if (res.rowCount === 0) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }
    return NextResponse.json({ deleted: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to delete user";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
