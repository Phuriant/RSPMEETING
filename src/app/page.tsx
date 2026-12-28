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

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export default function DashboardPage() {
  const { bookings, rooms, holidays } = useAppStore();
  const [viewMode, setViewMode] = useState<"month" | "week">("month");
  const [year, setYear] = useState(2026);
  const [month, setMonth] = useState(0); // Jan 2026
  const [weekIndex, setWeekIndex] = useState(2); // Week containing Jan 15
  const [selectedBooking, setSelectedBooking] = useState<BookingRecord | null>(null);

  const weeks = useMemo(() => buildMondayFirstMonthGrid(year, month), [year, month]);

  // "Today" reference date for Jan 2026 demo view (2026-01-15)
  const todayIso = "2026-01-15";
  const todaysCount = useMemo(
    () =>
      bookings.filter(
        (b) => b.status !== "Rejected" && b.startDate <= todayIso && b.endDate >= todayIso
      ).length,
    [bookings]
  );

  const handlePrev = () => {
    if (viewMode === "week") {
      if (weekIndex > 0) {
        setWeekIndex(weekIndex - 1);
        return;
      }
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
            <CalendarDays size={24} strokeWidth={2} />
          </div>
          <div>
            <div className="today-label">TODAY&apos;S MEETINGS</div>
            <div className="today-value-row">
              <span className="today-count">{todaysCount}</span>
              <span className="today-unit">ITEMS</span>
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
              Month
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === "week"}
              className={`seg-tab${viewMode === "week" ? " active" : ""}`}
              onClick={() => setViewMode("week")}
            >
              Week
            </button>
          </div>

          <div className="month-switcher">
            <button
              type="button"
              className="month-nav-btn"
              onClick={handlePrev}
              aria-label="Previous period"
            >
              <ChevronLeft size={17} />
            </button>
            <span className="month-label">
              {MONTHS_SHORT[month]} {year}
            </span>
            <button
              type="button"
              className="month-nav-btn"
              onClick={handleNext}
              aria-label="Next period"
            >
              <ChevronRight size={17} />
            </button>
          </div>

          <div className="calendar-legend">
            <span className="legend-item">
              <span className="legend-swatch approved" />
              Approved
            </span>
            <span className="legend-item">
              <span className="legend-swatch pending" />
              Pending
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
          <div className="cal-weeks">
            {weeks.map((weekDates, idx) => {
              const segments = layoutWeekEvents(weekDates, bookings);
              const laneCount = segments.reduce((max, s) => Math.max(max, s.lane + 1), 0);
              const rowMinHeight = Math.max(118, 48 + laneCount * 31);

              return (
                <div key={idx} className="cal-week-row">
                  <div className="cal-days-bg" style={{ minHeight: `${rowMinHeight}px` }}>
                    {weekDates.map((d) => {
                      const iso = formatIsoDate(d);
                      const isOutside = d.getMonth() !== month;
                      const holiday = holidays[iso];
                      return (
                        <div
                          key={iso}
                          className={`cal-day-cell${isOutside ? " outside" : ""}${iso === todayIso ? " today" : ""}`}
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
                    {segments.map((seg) => {
                      const isApproved = seg.event.status === "Approved";
                      const fullBooking = bookings.find((b) => b.id === seg.event.id) ?? null;
                      return (
                        <button
                          key={`${seg.event.id}-${idx}`}
                          type="button"
                          onClick={() => setSelectedBooking(fullBooking)}
                          className={`cal-event-pill ${isApproved ? "approved" : "pending"}`}
                          style={{
                            gridColumn: `${seg.colStart} / span ${seg.colSpan}`,
                            gridRow: seg.lane + 1,
                            backgroundColor: isApproved ? seg.event.color : "#FFFFFF",
                            color: isApproved ? "#FFFFFF" : seg.event.color,
                          }}
                          title={`${seg.event.startTime} ${seg.event.title} (${seg.event.status})`}
                        >
                          {isApproved ? (
                            <Check size={13} strokeWidth={2.8} aria-hidden="true" />
                          ) : (
                            <Hand size={13} strokeWidth={2.2} aria-hidden="true" />
                          )}
                          <span className="cal-event-time">{seg.event.startTime}</span>
                          <span>{seg.event.title}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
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
                    <span className="cal-day-num">{d.getDate()}</span>
                    {holiday && <span className="holiday-tag">{holiday}</span>}
                  </div>
                  {dayEvents.map((ev) => {
                    const isApproved = ev.status === "Approved";
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => setSelectedBooking(ev)}
                        className={`week-event-card ${isApproved ? "approved" : "pending"}`}
                        style={{
                          backgroundColor: isApproved ? ev.color : "#FFFFFF",
                          color: isApproved ? "#FFFFFF" : ev.color,
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: 5, fontWeight: 700 }}>
                          {isApproved ? <Check size={13} strokeWidth={2.8} /> : <Hand size={13} strokeWidth={2.2} />}
                          <span>{ev.startTime} – {ev.endTime}</span>
                        </div>
                        <div style={{ fontWeight: 600 }}>{ev.title}</div>
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        )}
      </section>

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
                <strong>Status:</strong>{" "}
                <span className={`status-badge ${selectedBooking.status.toLowerCase()}`}>
                  {selectedBooking.status}
                </span>
              </div>
              <div><strong>Room:</strong> {getRoomLabel(selectedBooking.roomId)}</div>
              <div>
                <strong>Date &amp; time:</strong> {isoToDMY(selectedBooking.startDate)} – {isoToDMY(selectedBooking.endDate)} ({selectedBooking.startTime} – {selectedBooking.endTime})
              </div>
              <div><strong>Coordinator:</strong> {selectedBooking.coordinator} ({selectedBooking.telephone})</div>
              <div><strong>Participants:</strong> {selectedBooking.participants}</div>
              <div><strong>Department:</strong> {selectedBooking.department} ({selectedBooking.organization})</div>
              {selectedBooking.equipment.length > 0 && (
                <div><strong>Equipment:</strong> {selectedBooking.equipment.join(", ")}</div>
              )}
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-navy" onClick={() => setSelectedBooking(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
