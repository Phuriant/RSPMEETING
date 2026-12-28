"use client";

import React, { useMemo, useState } from "react";
import { CalendarCheck2, Check, Clock3, Layers, Search, X } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { isoToDMY } from "@/lib/calendar";

const PAGE_SIZE = 5;

const STATUS_TH: Record<string, string> = {
  Approved: "อนุมัติแล้ว",
  Pending: "รออนุมัติ",
  Rejected: "ไม่อนุมัติ",
};

function RoomThumbnail({ accent }: { accent: string }) {
  return (
    <div className="room-thumb" aria-hidden="true">
      <svg width="58" height="42" viewBox="0 0 58 42" fill="none">
        <rect width="58" height="42" fill="#F4F0FF" />
        <rect x="0" y="28" width="58" height="14" fill="#E5E0F5" />
        <rect x="8" y="8" width="42" height="15" rx="3" fill={accent} fillOpacity="0.18" stroke={accent} strokeWidth="1.5" />
        <rect x="14" y="24" width="30" height="7" rx="3.5" fill={accent} />
        <circle cx="19" cy="34" r="2.2" fill="#1A0058" />
        <circle cx="29" cy="34" r="2.2" fill="#1A0058" />
        <circle cx="39" cy="34" r="2.2" fill="#1A0058" />
      </svg>
    </div>
  );
}

export default function MyBookingsPage() {
  const { bookings, rooms, decideBooking, showToast } = useAppStore();
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState<string | null>(null);

  const stats = useMemo(() => {
    const approved = bookings.filter((b) => b.status === "Approved").length;
    const pending = bookings.filter((b) => b.status === "Pending").length;
    return { total: bookings.length, approved, pending };
  }, [bookings]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return bookings;
    return bookings.filter((b) => {
      const room = rooms.find((r) => r.id === b.roomId);
      const statusThai = STATUS_TH[b.status] ?? b.status;
      const hay = `${b.title} ${b.usedFor} ${b.department} ${b.status} ${statusThai} ${room?.name ?? ""} ${room?.roomNumber ?? ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [bookings, query, rooms]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const handleDecision = async (id: string, status: "Approved" | "Rejected") => {
    setBusyId(id);
    const err = await decideBooking(id, status);
    setBusyId(null);
    if (err) showToast(err);
  };

  return (
    <>
      <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: "var(--navy)" }}>
        ประวัติการจองทั้งหมด
      </h2>

      <div className="stats-grid-3">
        <div className="card stat-card">
          <div>
            <div className="stat-label">การจองทั้งหมด</div>
            <div className="stat-value">{stats.total}</div>
          </div>
          <div className="stat-badge-icon navy" aria-hidden="true">
            <Layers size={22} />
          </div>
        </div>

        <div className="card stat-card">
          <div>
            <div className="stat-label">อนุมัติแล้ว</div>
            <div className="stat-value">{stats.approved}</div>
          </div>
          <div className="stat-badge-icon green" aria-hidden="true">
            <CalendarCheck2 size={22} />
          </div>
        </div>

        <div className="card stat-card">
          <div>
            <div className="stat-label">รออนุมัติ</div>
            <div className="stat-value">{stats.pending}</div>
          </div>
          <div className="stat-badge-icon amber" aria-hidden="true">
            <Clock3 size={22} />
          </div>
        </div>
      </div>

      <section className="card">
        <div className="toolbar-row">
          <div className="search-wrap">
            <Search size={17} aria-hidden="true" />
            <input
              type="search"
              className="pill-input"
              placeholder="ค้นหาชื่อห้อง ชื่อการประชุม หรือสถานะ..."
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
            />
          </div>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>รายละเอียดห้อง</th>
                <th>วันและเวลา</th>
                <th>รายละเอียดการประชุม</th>
                <th>สถานะ</th>
                <th>จัดการ</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: "center", color: "var(--text-muted)", padding: 28 }}>
                    ไม่พบรายการจองห้องประชุม
                  </td>
                </tr>
              ) : (
                pageRows.map((b) => {
                  const room = rooms.find((r) => r.id === b.roomId);
                  return (
                    <tr key={b.id}>
                      <td>
                        <div className="room-cell">
                          <RoomThumbnail accent={room?.accent ?? "#2563EB"} />
                          <div>
                            <div className="room-name">{room?.name ?? b.roomId}</div>
                            <div className="room-meta">
                              {[room?.floor, room?.roomNumber].filter(Boolean).join(" · ") || "—"}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>
                          {isoToDMY(b.startDate)}
                          {b.endDate !== b.startDate ? ` – ${isoToDMY(b.endDate)}` : ""}
                        </div>
                        <div className="room-meta">
                          {b.startTime} – {b.endTime} น.
                        </div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600, color: "var(--navy)" }}>{b.title}</div>
                        <div className="room-meta">
                          {b.usedFor} · {b.department} · {b.participants} คน
                        </div>
                      </td>
                      <td>
                        <span className={`status-badge ${b.status.toLowerCase()}`}>
                          {STATUS_TH[b.status] ?? b.status}
                        </span>
                      </td>
                      <td>
                        {b.status === "Pending" ? (
                          <div className="action-btns">
                            <button
                              type="button"
                              className="icon-action-btn edit"
                              disabled={busyId === b.id}
                              onClick={() => handleDecision(b.id, "Approved")}
                              aria-label={`อนุมัติ ${b.title}`}
                              title="อนุมัติ"
                            >
                              <Check size={15} strokeWidth={2.6} />
                            </button>
                            <button
                              type="button"
                              className="icon-action-btn delete"
                              disabled={busyId === b.id}
                              onClick={() => handleDecision(b.id, "Rejected")}
                              aria-label={`ไม่อนุมัติ ${b.title}`}
                              title="ไม่อนุมัติ"
                            >
                              <X size={15} strokeWidth={2.6} />
                            </button>
                          </div>
                        ) : (
                          <span style={{ fontSize: 12.5, color: "var(--text-muted)" }}>—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="pagination-bar">
          <span className="pagination-info">
            แสดง {filtered.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1}–
            {Math.min(safePage * PAGE_SIZE, filtered.length)} จาก {filtered.length} รายการ
          </span>
          <div className="pagination-controls">
            <button
              type="button"
              className="page-btn"
              disabled={safePage === 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              ก่อนหน้า
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((num) => (
              <button
                key={num}
                type="button"
                className={`page-btn${num === safePage ? " active" : ""}`}
                onClick={() => setPage(num)}
              >
                {num}
              </button>
            ))}
            <button
              type="button"
              className="page-btn"
              disabled={safePage === totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              ถัดไป
            </button>
          </div>
        </div>
      </section>
    </>
  );
}
