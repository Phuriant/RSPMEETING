"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Calendar, CalendarClock, ChevronLeft, ChevronRight, Clock, Sun, Sunset } from "lucide-react";
import { buildMondayFirstMonthGrid, formatIsoDate, isoToDMY, parseDMYToIso } from "@/lib/calendar";

interface Props {
  startDate: string; // DD/MM/YYYY
  startTime: string; // HH:MM (24h)
  endDate: string;   // DD/MM/YYYY
  endTime: string;   // HH:MM (24h)
  onChangeStartDate: (dmy: string) => void;
  onChangeStartTime: (hhmm: string) => void;
  onChangeEndDate: (dmy: string) => void;
  onChangeEndTime: (hhmm: string) => void;
}

const TH_DAYS_SHORT = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."];
const TH_WEEKDAYS_MON = ["จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส.", "อา."];
const TH_MONTHS_SHORT = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
const TH_MONTHS_FULL = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม",
];

interface TimeOption {
  value: string;
  label: string;
  period: string;
}

const TIME_OPTIONS: TimeOption[] = [];
for (let h = 8; h <= 18; h++) {
  for (const m of [0, 30]) {
    if (h === 18 && m === 30) continue;
    const value = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
    let period = "เช้า";
    if (h === 12) period = "เที่ยง";
    else if (h >= 13 && h <= 16) period = "บ่าย";
    else if (h >= 17) period = "เย็น";
    TIME_OPTIONS.push({ value, label: `${value} น. (${period})`, period });
  }
}

const PRESETS = [
  { id: "morning", label: "ครึ่งวันเช้า", sub: "08:30 – 12:00 น.", start: "08:30", end: "12:00" },
  { id: "afternoon", label: "ครึ่งวันบ่าย", sub: "13:00 – 16:30 น.", start: "13:00", end: "16:30" },
  { id: "fullday", label: "เต็มวัน", sub: "08:30 – 16:30 น.", start: "08:30", end: "16:30" },
];

function formatThaiShort(iso: string | null): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return `${TH_DAYS_SHORT[dt.getDay()]} ${d} ${TH_MONTHS_SHORT[m - 1]} ${y + 543}`;
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

function MiniDateField({
  id,
  label,
  valueDmy,
  rangeStartIso,
  rangeEndIso,
  onSelectDmy,
}: {
  id: string;
  label: string;
  valueDmy: string;
  rangeStartIso: string | null;
  rangeEndIso: string | null;
  onSelectDmy: (dmy: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const selectedIso = parseDMYToIso(valueDmy);
  const todayIso = useMemo(() => formatIsoDate(new Date()), []);

  const initialDate = useMemo(() => {
    if (selectedIso) {
      const [y, m, d] = selectedIso.split("-").map(Number);
      return new Date(y, m - 1, d);
    }
    return new Date();
  }, [selectedIso]);

  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, []);

  const weeks = useMemo(() => buildMondayFirstMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  return (
    <div className="mini-date-wrap" ref={wrapRef}>
      <button
        type="button"
        id={id}
        className="pill-input date-trigger-btn"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={label}
      >
        <Calendar size={16} style={{ color: "var(--navy)", flexShrink: 0 }} />
        <span className="date-trigger-main">{valueDmy || "DD/MM/YYYY"}</span>
        {selectedIso && <span className="date-trigger-thai">{formatThaiShort(selectedIso)}</span>}
      </button>

      {open && (
        <div className="mini-cal-popover" role="dialog" aria-label={`เลือก${label}`}>
          <div className="mini-cal-head">
            <button type="button" className="mini-cal-nav" onClick={prevMonth} aria-label="เดือนก่อนหน้า">
              <ChevronLeft size={16} />
            </button>
            <span className="mini-cal-title">
              {TH_MONTHS_FULL[viewMonth]} {viewYear + 543}
            </span>
            <button type="button" className="mini-cal-nav" onClick={nextMonth} aria-label="เดือนถัดไป">
              <ChevronRight size={16} />
            </button>
          </div>

          <div className="mini-cal-weekdays">
            {TH_WEEKDAYS_MON.map((wd) => (
              <span key={wd}>{wd}</span>
            ))}
          </div>

          <div className="mini-cal-grid">
            {weeks.flat().map((d) => {
              const iso = formatIsoDate(d);
              const isOutside = d.getMonth() !== viewMonth;
              const isSelected = iso === selectedIso;
              const isInRange =
                Boolean(rangeStartIso && rangeEndIso && iso > rangeStartIso && iso < rangeEndIso);
              const isToday = iso === todayIso;
              return (
                <button
                  key={iso}
                  type="button"
                  className={`mini-cal-day${isOutside ? " outside" : ""}${isSelected ? " selected" : ""}${isInRange ? " in-range" : ""}${isToday ? " today" : ""}`}
                  onClick={() => {
                    onSelectDmy(isoToDMY(iso));
                    setOpen(false);
                  }}
                >
                  {d.getDate()}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export function DateTimeSchedulePicker({
  startDate,
  startTime,
  endDate,
  endTime,
  onChangeStartDate,
  onChangeStartTime,
  onChangeEndDate,
  onChangeEndTime,
}: Props) {
  const startIso = parseDMYToIso(startDate);
  const endIso = parseDMYToIso(endDate);

  const handleStartDateChange = (nextDmy: string) => {
    onChangeStartDate(nextDmy);
    const nextIso = parseDMYToIso(nextDmy);
    if (nextIso && (!endIso || endIso < nextIso)) {
      onChangeEndDate(nextDmy);
    }
  };

  const handleStartTimeChange = (nextStart: string) => {
    onChangeStartTime(nextStart);
    if (startIso && endIso && startIso === endIso && toMinutes(endTime) <= toMinutes(nextStart)) {
      const idx = TIME_OPTIONS.findIndex((t) => t.value === nextStart);
      const nextEnd = TIME_OPTIONS[Math.min(idx + 2, TIME_OPTIONS.length - 1)]?.value ?? "17:00";
      onChangeEndTime(nextEnd);
    }
  };

  const applyPreset = (start: string, end: string) => {
    onChangeStartTime(start);
    onChangeEndTime(end);
    if (startIso && (!endIso || endIso < startIso)) {
      onChangeEndDate(startDate);
    }
  };

  const summaryText = useMemo(() => {
    if (!startIso || !endIso) return "กรุณาเลือกวันและเวลาที่ต้องการจอง";
    if (startIso === endIso) {
      const diffMins = toMinutes(endTime) - toMinutes(startTime);
      if (diffMins <= 0) return "เวลาสิ้นสุดต้องมากกว่าเวลาเริ่มต้น";
      const hrs = Math.floor(diffMins / 60);
      const mins = diffMins % 60;
      const dur = [hrs > 0 ? `${hrs} ชม.` : "", mins > 0 ? `${mins} นาที` : ""].filter(Boolean).join(" ");
      return `${formatThaiShort(startIso)} · ${startTime} – ${endTime} น. (${dur})`;
    }
    const [sy, sm, sd] = startIso.split("-").map(Number);
    const [ey, em, ed] = endIso.split("-").map(Number);
    const days = Math.round((new Date(ey, em - 1, ed).getTime() - new Date(sy, sm - 1, sd).getTime()) / 86400000) + 1;
    return `${formatThaiShort(startIso)} (${startTime} น.) ถึง ${formatThaiShort(endIso)} (${endTime} น.) · รวม ${days} วัน`;
  }, [startIso, endIso, startTime, endTime]);

  return (
    <div className="field-group full-span schedule-panel">
      <div className="schedule-panel-head">
        <div className="field-label-row">
          <span className="field-icon" aria-hidden="true">
            <CalendarClock size={16} />
          </span>
          <div>
            <div className="field-label">
              วันและเวลาที่จอง<span className="req-star">*</span>
            </div>
            <div className="schedule-sub">ระบบเวลา 24 ชั่วโมง (ไม่มี AM/PM) · เลือกช่วงเวลาด่วนหรือกำหนดเอง</div>
          </div>
        </div>

        <div className="preset-pills" role="group" aria-label="ช่วงเวลาด่วน">
          {PRESETS.map((p) => {
            const active = startTime === p.start && endTime === p.end && startDate === endDate;
            return (
              <button
                key={p.id}
                type="button"
                className={`preset-pill${active ? " active" : ""}`}
                onClick={() => applyPreset(p.start, p.end)}
              >
                {p.id === "afternoon" ? <Sunset size={13} /> : <Sun size={13} />}
                <span>{p.label}</span>
                <span className="preset-pill-sub">{p.sub}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="schedule-grid-2">
        <div className="schedule-box">
          <div className="schedule-box-label">วันและเวลาเริ่มต้น</div>
          <div className="datetime-row">
            <MiniDateField
              id="startDate"
              label="วันเริ่มต้น"
              valueDmy={startDate}
              rangeStartIso={startIso}
              rangeEndIso={endIso}
              onSelectDmy={handleStartDateChange}
            />
            <div className="time-select-wrap">
              <Clock size={15} className="time-select-icon" aria-hidden="true" />
              <select
                aria-label="Start time"
                className="pill-select time-select-input"
                value={startTime}
                onChange={(e) => handleStartTimeChange(e.target.value)}
              >
                {TIME_OPTIONS.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="schedule-box">
          <div className="schedule-box-label">วันและเวลาสิ้นสุด</div>
          <div className="datetime-row">
            <MiniDateField
              id="endDate"
              label="วันสิ้นสุด"
              valueDmy={endDate}
              rangeStartIso={startIso}
              rangeEndIso={endIso}
              onSelectDmy={onChangeEndDate}
            />
            <div className="time-select-wrap">
              <Clock size={15} className="time-select-icon" aria-hidden="true" />
              <select
                aria-label="End time"
                className="pill-select time-select-input"
                value={endTime}
                onChange={(e) => onChangeEndTime(e.target.value)}
              >
                {TIME_OPTIONS.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>

      <div className="schedule-summary-bar">
        <Clock size={15} aria-hidden="true" />
        <span>
          <strong>สรุปเวลาจอง:</strong> {summaryText}
        </span>
      </div>
    </div>
  );
}
