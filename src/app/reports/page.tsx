"use client";

import React, { useEffect, useState } from "react";
import { CalendarCheck, FileSpreadsheet, FileText, TrendingUp } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { parseDMYToIso } from "@/lib/calendar";

interface Point {
  label: string;
  value: number;
}

const TOTAL_TREND: Point[] = [
  { label: "W1", value: 24 },
  { label: "W2", value: 36 },
  { label: "W3", value: 31 },
  { label: "W4", value: 44 },
  { label: "W5", value: 38 },
  { label: "W6", value: 52 },
];

const CONFIRMED_TREND: Point[] = [
  { label: "W1", value: 19 },
  { label: "W2", value: 30 },
  { label: "W3", value: 27 },
  { label: "W4", value: 39 },
  { label: "W5", value: 34 },
  { label: "W6", value: 46 },
];

const ROOM_RATES = [
  { name: "Grand Sapphire", rate: 92, color: "#2563EB" },
  { name: "Orchid Exec", rate: 84, color: "#7C3AED" },
  { name: "Lotus Studio", rate: 76, color: "#0D9488" },
  { name: "Skyline Board", rate: 89, color: "#EA580C" },
  { name: "Jasmine Pod", rate: 68, color: "#DB2777" },
  { name: "Emerald Hall", rate: 95, color: "#16A34A" },
];

interface TooltipState {
  text: string;
  x: number;
  y: number;
}

function AreaChartCard({
  title,
  data,
  stroke,
  gradientId,
  onHover,
}: {
  title: string;
  data: Point[];
  stroke: string;
  gradientId: string;
  onHover: (tip: TooltipState | null) => void;
}) {
  const width = 480;
  const height = 220;
  const pad = { top: 18, right: 20, bottom: 32, left: 38 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const maxVal = 60;

  const coords = data.map((d, i) => ({
    ...d,
    x: pad.left + (i / (data.length - 1)) * plotW,
    y: pad.top + plotH - (d.value / maxVal) * plotH,
  }));

  const linePath = coords
    .map((c, i) => `${i === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(" ");

  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(pad.top + plotH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(pad.top + plotH).toFixed(1)} Z`;

  return (
    <div className="card">
      <h3 className="chart-card-title">{title}</h3>
      <svg viewBox={`0 0 ${width} ${height}`} className="svg-chart" role="img" aria-label={title}>
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={stroke} stopOpacity="0.32" />
            <stop offset="100%" stopColor={stroke} stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {[0, 20, 40, 60].map((tick) => {
          const y = pad.top + plotH - (tick / maxVal) * plotH;
          return (
            <g key={tick}>
              <line x1={pad.left} y1={y} x2={width - pad.right} y2={y} stroke="#ECE8F8" strokeDasharray="4 4" />
              <text x={pad.left - 10} y={y + 4} textAnchor="end" fontSize="11" fill="#645C7F">
                {tick}
              </text>
            </g>
          );
        })}

        <path d={areaPath} fill={`url(#${gradientId})`} />
        <path d={linePath} fill="none" stroke={stroke} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />

        {coords.map((c) => (
          <g key={c.label}>
            <circle
              cx={c.x}
              cy={c.y}
              r="5.5"
              fill="#FFFFFF"
              stroke={stroke}
              strokeWidth="3"
              className="chart-point"
              onMouseMove={(e) =>
                onHover({ text: `${c.label}: ${c.value} ครั้ง`, x: e.clientX + 12, y: e.clientY - 32 })
              }
              onMouseLeave={() => onHover(null)}
            />
            <text x={c.x} y={height - 10} textAnchor="middle" fontSize="11.5" fill="#645C7F">
              {c.label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

export default function ReportsPage() {
  const { showToast, dbConnected } = useAppStore();
  const [startDate, setStartDate] = useState("01/01/2026");
  const [endDate, setEndDate] = useState("31/01/2026");
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  const [totalBookings, setTotalBookings] = useState(179);
  const [overallUtil, setOverallUtil] = useState(85);
  const [trendAll, setTrendAll] = useState<Point[]>(TOTAL_TREND);
  const [trendConfirmed, setTrendConfirmed] = useState<Point[]>(CONFIRMED_TREND);
  const [roomRates, setRoomRates] = useState(ROOM_RATES);

  useEffect(() => {
    if (!dbConnected) return;
    const sIso = parseDMYToIso(startDate);
    const eIso = parseDMYToIso(endDate);
    if (!sIso || !eIso || eIso < sIso) return;
    let active = true;
    fetch(`/api/reports?start=${sIso}&end=${eIso}`)
      .then((res) => res.json())
      .then((json) => {
        if (!active || !json?.connected || !json?.data) return;
        const d = json.data;
        if (d.totalBookings > 0) {
          setTotalBookings(d.totalBookings);
          setOverallUtil(Math.round(d.overallUtilization));
        }
        if (Array.isArray(d.trendAll) && d.trendAll.length >= 2) setTrendAll(d.trendAll);
        if (Array.isArray(d.trendConfirmed) && d.trendConfirmed.length >= 2) setTrendConfirmed(d.trendConfirmed);
        if (Array.isArray(d.roomRates) && d.roomRates.length > 0 && d.totalBookings > 0) {
          setRoomRates(d.roomRates);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [dbConnected, startDate, endDate]);

  const handleExportPdf = () => {
    showToast("กำลังเตรียมไฟล์ PDF รายงานการใช้งานห้องประชุม");
    if (typeof window !== "undefined") {
      window.print();
    }
  };

  const handleExportExcel = () => {
    const header = "Room,Utilization (%)\n";
    const rows = roomRates.map((r) => `"${r.name}",${r.rate}`).join("\n");
    const blob = new Blob(["\uFEFF" + header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `room-utilization-${startDate.replace(/\//g, "-")}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showToast("ส่งออกไฟล์ Excel เรียบร้อย");
  };

  // Bar chart geometry
  const barW = 920;
  const barH = 270;
  const bPad = { top: 24, right: 24, bottom: 44, left: 46 };
  const bPlotW = barW - bPad.left - bPad.right;
  const bPlotH = barH - bPad.top - bPad.bottom;
  const slotW = bPlotW / Math.max(1, roomRates.length);
  const colW = Math.min(64, slotW * 0.56);

  return (
    <>
      <div className="report-kpi-grid">
        <div className="card kpi-card">
          <div>
            <div className="kpi-title">จำนวนการจองห้อง</div>
            <div className="kpi-number">
              <span>{totalBookings}</span>
              <span className="kpi-unit">ครั้ง</span>
            </div>
          </div>
          <div className="stat-badge-icon navy" aria-hidden="true">
            <CalendarCheck size={24} />
          </div>
        </div>

        <div className="card kpi-card">
          <div>
            <div className="kpi-title">อัตราการจองรวม</div>
            <div className="kpi-number">
              <span>{overallUtil}%</span>
            </div>
          </div>
          <div className="stat-badge-icon green" aria-hidden="true">
            <TrendingUp size={24} />
          </div>
        </div>
      </div>

      <section className="card report-filters-card">
        <div className="date-filter-group">
          <div className="mini-field">
            <label htmlFor="report-start">Start date</label>
            <input
              id="report-start"
              type="text"
              className="pill-input"
              placeholder="DD/MM/YYYY"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>
          <div className="mini-field">
            <label htmlFor="report-end">End date</label>
            <input
              id="report-end"
              type="text"
              className="pill-input"
              placeholder="DD/MM/YYYY"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
        </div>

        <div className="export-actions">
          <button type="button" className="btn btn-danger" onClick={handleExportPdf}>
            <FileText size={16} />
            <span>Export PDF</span>
          </button>
          <button type="button" className="btn btn-success" onClick={handleExportExcel}>
            <FileSpreadsheet size={16} />
            <span>Export Excel</span>
          </button>
        </div>
      </section>

      <div className="charts-grid-2">
        <AreaChartCard
          title="แนวโน้มการจอง (ทั้งหมด)"
          data={trendAll}
          stroke="#2563EB"
          gradientId="areaTotalGrad"
          onHover={setTooltip}
        />
        <AreaChartCard
          title="แนวโน้มการจอง (ยืนยันแล้ว)"
          data={trendConfirmed}
          stroke="#16A34A"
          gradientId="areaConfirmedGrad"
          onHover={setTooltip}
        />
      </div>

      <section className="card">
        <h3 className="chart-card-title">อัตราการจองของแต่ละห้อง</h3>
        <svg
          viewBox={`0 0 ${barW} ${barH}`}
          className="svg-chart"
          role="img"
          aria-label="อัตราการจองของแต่ละห้อง 0 ถึง 100 เปอร์เซ็นต์"
        >
          {[0, 25, 50, 75, 100].map((tick) => {
            const y = bPad.top + bPlotH - (tick / 100) * bPlotH;
            return (
              <g key={tick}>
                <line
                  x1={bPad.left}
                  y1={y}
                  x2={barW - bPad.right}
                  y2={y}
                  stroke="#ECE8F8"
                  strokeDasharray="4 4"
                />
                <text x={bPad.left - 10} y={y + 4} textAnchor="end" fontSize="11.5" fill="#645C7F">
                  {tick}
                </text>
              </g>
            );
          })}

          {roomRates.map((room, i) => {
            const cx = bPad.left + slotW * i + slotW / 2;
            const x = cx - colW / 2;
            const h = (room.rate / 100) * bPlotH;
            const y = bPad.top + bPlotH - h;
            return (
              <g key={room.name}>
                <rect
                  x={x}
                  y={y}
                  width={colW}
                  height={h}
                  rx="14"
                  ry="14"
                  fill={room.color}
                  className="chart-bar-rect"
                  onMouseMove={(e) =>
                    setTooltip({
                      text: `${room.name}: ${room.rate}%`,
                      x: e.clientX + 12,
                      y: e.clientY - 32,
                    })
                  }
                  onMouseLeave={() => setTooltip(null)}
                />
                <text
                  x={cx}
                  y={y - 7}
                  textAnchor="middle"
                  fontSize="12"
                  fontWeight="700"
                  fill="#1A0058"
                >
                  {room.rate}%
                </text>
                <text x={cx} y={barH - 14} textAnchor="middle" fontSize="12" fill="#645C7F">
                  {room.name}
                </text>
              </g>
            );
          })}
        </svg>
      </section>

      {tooltip && (
        <div
          className="chart-tooltip"
          style={{ left: `${tooltip.x}px`, top: `${tooltip.y}px` }}
          role="tooltip"
        >
          {tooltip.text}
        </div>
      )}
    </>
  );
}
