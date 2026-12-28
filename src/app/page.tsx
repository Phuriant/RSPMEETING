"use client";

import React, { useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Check, Hand, X } from "lucide-react";
import { useAppStore, BookingRecord } from "@/lib/store";
import {
  buildMondayFirstMonthGrid,
  formatIsoDate,
  isoToDMY,
  layoutWeekEvents,
} from "@/lib/calendar";

const WEEKDAYS = ["จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส.", "อา."];
const MONTHS_SHORT = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
const STATUS_TH: Record<string, string> = {
  Approved: "อนุมัติแล้ว",
  Pending: "รออนุมัติ",
  Rejected: "ไม่อนุมัติ",
};
const MAX_VISIBLE_LANES = 2;

export default function DashboardPage() {
  const { bookings, rooms, holidays, decideBooking } = useAppStore();
  const [viewMode, setViewMode] = useState<"month" | "week">("month");
  const now = useMemo(() => new Date(), []);
  const [year, setYear] = useState(() => now.getFullYear());
  const [month, setMonth] = useState(() => now.getMonth());
  const [weekIndex, setWeekIndex] = useState(0);
  const [selectedBooking, setSelectedBooking] = useState<BookingRecord | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [deciding, setDeciding] = useState(false);
  const [decideError, setDecideError] = useState<string | null>(null);
  const [hoverTip, setHoverTip] = useState<{
    booking: BookingRecord;
    x: number;
    y: number;
  } | null>(null);

  const showHoverTip = (booking: BookingRecord, e: React.MouseEvent) => {
    const x = Math.min(e.clientX + 14, window.innerWidth - 290);
    const y = Math.min(e.clientY + 14, window.innerHeight - 130);
    setHoverTip({ booking, x, y });
  };

  const weeks = useMemo(() => buildMondayFirstMonthGrid(year, month), [year, month]);
  const todayIso = useMemo(() => formatIsoDate(now), [now]);

  const findTodayWeekIndex = (y: number, m: number) => {
    const grid = buildMondayFirstMonthGrid(y, m);
    const idx = grid.findIndex((row) => row.some((d) => formatIsoDate(d) === todayIso));
    return idx >= 0 ? idx : 0;
  };

  const todaysCount = useMemo(
    () =>
      bookings.filter(
        (b) => b.status !== "Rejected" && b.startDate <= todayIso && b.endDate >= todayIso
      ).length,
    [bookings, todayIso]
  );

  const jumpToToday = () => {
    const ty = now.getFullYear();
    const tm = now.getMonth();
    setYear(ty);
    setMonth(tm);
    setWeekIndex(findTodayWeekIndex(ty, tm));
  };

  const openWeekView = () => {
    const ty = now.getFullYear();
    const tm = now.getMonth();
    setYear(ty);
    setMonth(tm);
    setWeekIndex(findTodayWeekIndex(ty, tm));
    setViewMode("week");
  };

  const handlePrev = () => {
    if (viewMode === "week") {
      if (weekIndex > 0) {
        setWeekIndex(weekIndex - 1);
        return;
      }
      const prevY = month === 0 ? year - 1 : year;
      const prevM = month === 0 ? 11 : month - 1;
      const prevWeeks = buildMondayFirstMonthGrid(prevY, prevM);
      const curStartIso = formatIsoDate(weeks[0][0]);
      const lastPrevStartIso = formatIsoDate(prevWeeks[prevWeeks.length - 1][0]);
      setYear(prevY);
      setMonth(prevM);
      setWeekIndex(lastPrevStartIso === curStartIso ? Math.max(0, prevWeeks.length - 2) : prevWeeks.length - 1);
      return;
    }
    if (month === 0) {
      setYear((y) => y - 1);
      setMonth(11);
    } else {
      setMonth((m) => m - 1);
    }
    setWeekIndex(0);
  };

  const handleNext = () => {
    if (viewMode === "week") {
      if (weekIndex < weeks.length - 1) {
        setWeekIndex(weekIndex + 1);
        return;
      }
      const nextY = month === 11 ? year + 1 : year;
      const nextM = month === 11 ? 0 : month + 1;
      const nextWeeks = buildMondayFirstMonthGrid(nextY, nextM);
      const curStartIso = formatIsoDate(weeks[weeks.length - 1][0]);
      const firstNextStartIso = formatIsoDate(nextWeeks[0][0]);
      setYear(nextY);
      setMonth(nextM);
      setWeekIndex(firstNextStartIso === curStartIso && nextWeeks.length > 1 ? 1 : 0);
      return;
    }
    if (month === 11) {
      setYear((y) => y + 1);
      setMonth(0);
    } else {
      setMonth((m) => m + 1);
    }
    setWeekIndex(0);
  };

  const activeWeek = weeks[Math.min(weekIndex, weeks.length - 1)] ?? weeks[0];

  const periodLabel = useMemo(() => {
    if (viewMode === "month") {
      return `${MONTHS_SHORT[month]} ${year + 543}`;
    }
    const start = activeWeek[0];
    const end = activeWeek[6];
    if (start.getMonth() === end.getMonth()) {
      return `${start.getDate()} – ${end.getDate()} ${MONTHS_SHORT[end.getMonth()]} ${end.getFullYear() + 543}`;
    }
    return `${start.getDate()} ${MONTHS_SHORT[start.getMonth()]} – ${end.getDate()} ${MONTHS_SHORT[end.getMonth()]} ${end.getFullYear() + 543}`;
  }, [viewMode, month, year, activeWeek]);

  const getRoomLabel = (roomId: string) => {
    const r = rooms.find((item) => item.id === roomId);
    if (!r) return roomId;
    const loc = [r.floor, r.roomNumber].filter(Boolean).join(", ");
    return loc ? `${r.name} (${loc})` : r.name;
  };

  return (
    <>
      <div className="dashboard-top">
        <div className="card today-card">
          <div className="today-icon" aria-hidden="true">
            <CalendarDays size={22} strokeWidth={2} />
          </div>
          <div>
            <div className="today-label">การประชุมวันนี้</div>
            <div className="today-value-row">
              <span className="today-count">{todaysCount}</span>
              <span className="today-unit">รายการ</span>
            </div>
          </div>
        </div>

        <div className="card calendar-controls-card">
          <div className="segmented-tabs" role="tablist" aria-label="Calendar view">
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === "month"}
              className={`seg-tab${viewMode === "month" ? " active" : ""}`}
              onClick={() => setViewMode("month")}
            >
              เดือน
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === "week"}
              className={`seg-tab${viewMode === "week" ? " active" : ""}`}
              onClick={openWeekView}
            >
              สัปดาห์
            </button>
          </div>

          <div className="month-switcher">
            <button
              type="button"
              className="month-nav-btn"
              onClick={handlePrev}
              aria-label="Previous period"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="month-label" style={{ minWidth: viewMode === "week" ? 185 : 110 }}>
              {periodLabel}
            </span>
            <button
              type="button"
              className="month-nav-btn"
              onClick={handleNext}
              aria-label="Next period"
            >
              <ChevronRight size={16} />
            </button>
            <button type="button" className="today-jump-btn" onClick={jumpToToday}>
              วันนี้
            </button>
          </div>

          <div className="calendar-legend">
            <span className="legend-item">
              <span className="legend-swatch approved" />
              อนุมัติแล้ว
            </span>
            <span className="legend-item">
              <span className="legend-swatch pending" />
              รออนุมัติ
            </span>
          </div>
        </div>
      </div>

      <section className="card calendar-card" aria-label="Room booking calendar">
        <div className="cal-header-row">
          {WEEKDAYS.map((day) => (
            <div key={day} className="cal-header-cell">
              {day}
            </div>
          ))}
        </div>

        {viewMode === "month" ? (
          <div
            className="cal-weeks"
            style={{ "--week-count": weeks.length } as React.CSSProperties}
          >
            {weeks.map((weekDates, idx) => {
              const allSegments = layoutWeekEvents(weekDates, bookings);
              const visibleSegments = allSegments.filter((s) => s.lane < MAX_VISIBLE_LANES);
              const hiddenCount = allSegments.length - visibleSegments.length;
              const firstHidden = allSegments.find((s) => s.lane >= MAX_VISIBLE_LANES);

              return (
                <div key={idx} className="cal-week-row">
                  <div className="cal-days-bg">
                    {weekDates.map((d, dayIdx) => {
                      const iso = formatIsoDate(d);
                      const isOutside = d.getMonth() !== month;
                      const isWeekend = dayIdx >= 5;
                      const holiday = holidays[iso];
                      return (
                        <div
                          key={iso}
                          className={`cal-day-cell${isOutside ? " outside" : ""}${isWeekend && !isOutside ? " weekend" : ""}${iso === todayIso ? " today" : ""}`}
                        >
                          <div className="cal-day-top">
                            <span className="cal-day-num">{d.getDate()}</span>
                            {holiday && <span className="holiday-tag">{holiday}</span>}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="cal-events-layer">
                    {visibleSegments.map((seg) => {
                      const isApproved = seg.event.status === "Approved";
                      const fullBooking = bookings.find((b) => b.id === seg.event.id) ?? null;
                      return (
                        <button
                          key={`${seg.event.id}-${idx}`}
                          type="button"
                          onClick={() => {
                            setHoverTip(null);
                            setSelectedBooking(fullBooking);
                          }}
                          onMouseEnter={(e) => fullBooking && showHoverTip(fullBooking, e)}
                          onMouseMove={(e) => fullBooking && showHoverTip(fullBooking, e)}
                          onMouseLeave={() => setHoverTip(null)}
                          className={`cal-event-pill ${isApproved ? "approved" : "pending"}`}
                          style={{
                            gridColumn: `${seg.colStart} / span ${seg.colSpan}`,
                            gridRow: seg.lane + 1,
                            backgroundColor: isApproved ? seg.event.color : "#FFFFFF",
                            color: isApproved ? "#FFFFFF" : seg.event.color,
                          }}
                        >
                          {isApproved ? (
                            <Check size={12} strokeWidth={2.8} aria-hidden="true" />
                          ) : (
                            <Hand size={12} strokeWidth={2.2} aria-hidden="true" />
                          )}
                          <span className="cal-event-time">{seg.event.startTime}</span>
                          <span>{seg.event.title}</span>
                        </button>
                      );
                    })}
                    {hiddenCount > 0 && firstHidden && (
                      <button
                        type="button"
                        className="cal-more-pill"
                        style={{
                          gridColumn: `${firstHidden.colStart} / span 1`,
                          gridRow: MAX_VISIBLE_LANES + 1,
                        }}
                        onClick={() => {
                          const target = bookings.find((b) => b.id === firstHidden.event.id) ?? null;
                          setSelectedBooking(target);
                        }}
                      >
                        +{hiddenCount} รายการ
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <>
            <div className="week-picker-strip" role="tablist" aria-label="เลือกสัปดาห์ในเดือน">
              {weeks.map((row, idx) => {
                const s = row[0];
                const e = row[6];
                const rowStartIso = formatIsoDate(s);
                const rowEndIso = formatIsoDate(e);
                const hasEvents = bookings.some(
                  (b) => b.status !== "Rejected" && b.startDate <= rowEndIso && b.endDate >= rowStartIso
                );
                const isTodayWeek = row.some((d) => formatIsoDate(d) === todayIso);
                const rangeText =
                  s.getMonth() === e.getMonth()
                    ? `${s.getDate()}–${e.getDate()} ${MONTHS_SHORT[e.getMonth()]}`
                    : `${s.getDate()} ${MONTHS_SHORT[s.getMonth()]}–${e.getDate()} ${MONTHS_SHORT[e.getMonth()]}`;

                return (
                  <button
                    key={rowStartIso}
                    type="button"
                    role="tab"
                    aria-selected={idx === weekIndex}
                    className={`week-pill${idx === weekIndex ? " active" : ""}`}
                    onClick={() => setWeekIndex(idx)}
                  >
                    <span>สัปดาห์ {idx + 1}</span>
                    <span className="week-pill-range">({rangeText})</span>
                    {isTodayWeek && <span className="week-pill-today">วันนี้</span>}
                    {hasEvents && <span className="week-pill-dot" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>

            <div className="week-view-grid">
            {activeWeek.map((d) => {
              const iso = formatIsoDate(d);
              const holiday = holidays[iso];
              const dayEvents = bookings.filter(
                (b) => b.status !== "Rejected" && b.startDate <= iso && b.endDate >= iso
              );
              return (
                <div key={iso} className="week-col">
                  <div className="week-col-head">
                    <span
                      className="cal-day-num"
                      style={
                        iso === todayIso
                          ? { background: "var(--blue)", color: "#FFFFFF" }
                          : undefined
                      }
                    >
                      {d.getDate()}
                    </span>
                    {holiday && <span className="holiday-tag">{holiday}</span>}
                  </div>
                  {dayEvents.map((ev) => {
                    const isApproved = ev.status === "Approved";
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => {
                          setHoverTip(null);
                          setSelectedBooking(ev);
                        }}
                        onMouseEnter={(e) => showHoverTip(ev, e)}
                        onMouseMove={(e) => showHoverTip(ev, e)}
                        onMouseLeave={() => setHoverTip(null)}
                        className={`week-event-card ${isApproved ? "approved" : "pending"}`}
                        style={{
                          backgroundColor: isApproved ? ev.color : "#FFFFFF",
                          color: isApproved ? "#FFFFFF" : ev.color,
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: 5, fontWeight: 700 }}>
                          {isApproved ? <Check size={13} strokeWidth={2.8} /> : <Hand size={13} strokeWidth={2.2} />}
                          <span>{ev.startTime} – {ev.endTime} น.</span>
                        </div>
                        <div style={{ fontWeight: 600 }}>{ev.title}</div>
                      </button>
                    );
                  })}
                </div>
              );
            })}
            </div>
          </>
        )}
      </section>

      {hoverTip && (
        <div
          className="cal-hover-tooltip"
          style={{ left: `${hoverTip.x}px`, top: `${hoverTip.y}px` }}
          role="tooltip"
        >
          <div className="cal-hover-title">{hoverTip.booking.title}</div>
          <div className="cal-hover-room">
            <span className="size-dot" style={{ background: hoverTip.booking.color }} />
            <span>{getRoomLabel(hoverTip.booking.roomId)}</span>
          </div>
          <div className="cal-hover-meta">
            <span>
              {hoverTip.booking.startTime} – {hoverTip.booking.endTime} น.
            </span>
            <span className={`cal-hover-status ${hoverTip.booking.status.toLowerCase()}`}>
              {STATUS_TH[hoverTip.booking.status] ?? hoverTip.booking.status}
            </span>
          </div>
        </div>
      )}

      {selectedBooking && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="bookingDetailTitle">
          <div className="modal-card">
            <div className="modal-header">
              <h2 className="modal-title" id="bookingDetailTitle">{selectedBooking.title}</h2>
              <button
                type="button"
                className="modal-close"
                onClick={() => setSelectedBooking(null)}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>
            <div className="modal-body" style={{ fontSize: 14, color: "var(--text)" }}>
              <div>
                <strong>สถานะ:</strong>{" "}
                <span className={`status-badge ${selectedBooking.status.toLowerCase()}`}>
                  {STATUS_TH[selectedBooking.status] ?? selectedBooking.status}
                </span>
              </div>
              <div><strong>ห้องประชุม:</strong> {getRoomLabel(selectedBooking.roomId)}</div>
              <div>
                <strong>วันและเวลา:</strong> {isoToDMY(selectedBooking.startDate)} – {isoToDMY(selectedBooking.endDate)} ({selectedBooking.startTime} – {selectedBooking.endTime} น.)
              </div>
              <div><strong>ผู้ประสานงาน:</strong> {selectedBooking.coordinator} ({selectedBooking.telephone})</div>
              <div><strong>จำนวนผู้เข้าร่วม:</strong> {selectedBooking.participants} คน</div>
              <div><strong>แผนก/หน่วยงาน:</strong> {selectedBooking.department} ({selectedBooking.organization})</div>
              {selectedBooking.equipment.length > 0 && (
                <div><strong>อุปกรณ์:</strong> {selectedBooking.equipment.join(", ")}</div>
              )}
              {selectedBooking.status === "Pending" && (
                <div className="mini-field" style={{ marginTop: 6 }}>
                  <label htmlFor="reject-reason-input">เหตุผลที่ไม่อนุมัติ (ระบุเฉพาะกรณีไม่อนุมัติ)</label>
                  <input
                    id="reject-reason-input"
                    type="text"
                    className="pill-input"
                    placeholder="เช่น ห้องติดซ่อมบำรุง หรือเวลาชนกับงานด่วน"
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                  />
                </div>
              )}
              {decideError && <div className="field-error" role="alert">{decideError}</div>}
            </div>
            <div className="modal-footer">
              {selectedBooking.status === "Pending" && (
                <>
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={deciding}
                    onClick={async () => {
                      setDeciding(true);
                      setDecideError(null);
                      const err = await decideBooking(selectedBooking.id, "Rejected", rejectReason);
                      setDeciding(false);
                      if (err) {
                        setDecideError(err);
                        return;
                      }
                      setRejectReason("");
                      setSelectedBooking(null);
                    }}
                  >
                    <X size={16} />
                    <span>ไม่อนุมัติ</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-success"
                    disabled={deciding}
                    onClick={async () => {
                      setDeciding(true);
                      setDecideError(null);
                      const err = await decideBooking(selectedBooking.id, "Approved");
                      setDeciding(false);
                      if (err) {
                        setDecideError(err);
                        return;
                      }
                      setRejectReason("");
                      setSelectedBooking(null);
                    }}
                  >
                    <Check size={16} />
                    <span>อนุมัติ</span>
                  </button>
                </>
              )}
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setRejectReason("");
                  setDecideError(null);
                  setSelectedBooking(null);
                }}
              >
                ปิด
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
