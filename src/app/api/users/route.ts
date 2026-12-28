import { NextRequest, NextResponse } from "next/server";
import { getPool, isDbConfigured } from "@/lib/db";

const AVATAR_COLORS = ["#1A0058", "#2563EB", "#7C3AED", "#0D9488", "#EA580C", "#DB2777", "#16A34A"];

export async function POST(req: NextRequest) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "DATABASE_URL is not configured" }, { status: 503 });
  }

  try {
    const { name, email, role, status } = await req.json();
    if (!name?.trim() || !email?.trim()) {
      return NextResponse.json({ error: "Name and email are required" }, { status: 400 });
    }
    const avatarColor = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
    const res = await getPool().query(
      `INSERT INTO meeting.app_user(full_name, email, role, status, avatar_color)
       VALUES ($1, lower(btrim($2)), $3, $4, $5)
       RETURNING id, full_name AS name, role, status, email, avatar_color AS "avatarColor"`,
      [name.trim(), email.trim(), role || "User", status || "Invited", avatarColor]
    );
    return NextResponse.json({ user: res.rows[0] }, { status: 201 });
  } catch (err: unknown) {
    const pgErr = err as { code?: string; message?: string };
    if (pgErr?.code === "23505") {
      return NextResponse.json({ error: "อีเมลนี้มีอยู่ในระบบแล้ว" }, { status: 409 });
    }
    return NextResponse.json({ error: pgErr?.message || "Failed to create user" }, { status: 500 });
  }
}
