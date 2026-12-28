"use client";

import React, { useEffect, useState } from "react";
import { CalendarCheck, FileSpreadsheet, FileText, TrendingUp } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { parseDMYToIso } from "@/lib/calendar";

interface Point {
  label: string;
  value: number;
}

interface RoomRate {
  name: string;
  rate: number;
  color: string;
}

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
  if (data.length === 0) {
    return (
      <div className="card">
        <h3 className="chart-card-title">{title}</h3>
        <div style={{ padding: "48px 16px", textAlign: "center", color: "var(--text-muted)", fontSize: 13.5 }}>
          ยังไม่มีข้อมูลในช่วงวันที่เลือก
        </div>
      </div>
    );
  }

  const width = 480;
  const height = 220;
  const pad = { top: 18, right: 20, bottom: 32, left: 38 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const maxVal = Math.max(5, Math.ceil(Math.max(...data.map((d) => d.value)) * 1.25));
  const ticks = [0, Math.round(maxVal / 3), Math.round((maxVal * 2) / 3), maxVal];

  const coords = data.map((d, i) => ({
    ...d,
    x: data.length === 1 ? pad.left + plotW / 2 : pad.left + (i / (data.length - 1)) * plotW,
    y: pad.top + plotH - (d.value / maxVal) * plotH,
  }));

  const linePath = coords
    .map((c, i) => `${i === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(" ");

  const areaPath =
    coords.length > 1
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(pad.top + plotH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(pad.top + plotH).toFixed(1)} Z`
      : "";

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

        {ticks.map((tick) => {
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

        {areaPath && <path d={areaPath} fill={`url(#${gradientId})`} />}
        {coords.length > 1 && (
          <path d={linePath} fill="none" stroke={stroke} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        )}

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
  const [endDate, setEndDate] = useState("31/12/2026");
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  const [reportLoading, setReportLoading] = useState(true);
  const [totalBookings, setTotalBookings] = useState(0);
  const [overallUtil, setOverallUtil] = useState(0);
  const [trendAll, setTrendAll] = useState<Point[]>([]);
  const [trendConfirmed, setTrendConfirmed] = useState<Point[]>([]);
  const [roomRates, setRoomRates] = useState<RoomRate[]>([]);

  useEffect(() => {
    if (!dbConnected) return;
    const sIso = parseDMYToIso(startDate);
    const eIso = parseDMYToIso(endDate);
    if (!sIso || !eIso || eIso < sIso) return;
    let active = true;
    setReportLoading(true);
    fetch(`/api/reports?start=${sIso}&end=${eIso}`, { cache: "no-store" })
      .then((res) => res.json())
      .then((json) => {
        if (!active || !json?.connected || !json?.data) return;
        const d = json.data;
        setTotalBookings(Number(d.totalBookings ?? 0));
        setOverallUtil(Math.round(Number(d.overallUtilization ?? 0)));
        setTrendAll(Array.isArray(d.trendAll) ? d.trendAll : []);
        setTrendConfirmed(Array.isArray(d.trendConfirmed) ? d.trendConfirmed : []);
        setRoomRates(Array.isArray(d.roomRates) ? d.roomRates : []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setReportLoading(false);
      });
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

  const barW = 920;
  const barH = 270;
  const bPad = { top: 24, right: 24, bottom: 44, left: 46 };
  const bPlotW = barW - bPad.left - bPad.right;
  const bPlotH = barH - bPad.top - bPad.bottom;
  const slotW = bPlotW / Math.max(1, roomRates.length);
  const colW = Math.min(54, slotW * 0.56);

  return (
    <>
      <div className="report-kpi-grid">
        <div className="card kpi-card">
          <div>
            <div className="kpi-title">จำนวนการจองห้อง</div>
            <div className="kpi-number">
              <span>{reportLoading ? "—" : totalBookings}</span>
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
              <span>{reportLoading ? "—" : `${overallUtil}%`}</span>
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
            <label htmlFor="report-start">วันที่เริ่มต้น</label>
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
            <label htmlFor="report-end">วันที่สิ้นสุด</label>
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
            <span>ส่งออก PDF</span>
          </button>
          <button type="button" className="btn btn-success" onClick={handleExportExcel}>
            <FileSpreadsheet size={16} />
            <span>ส่งออก Excel</span>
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
        {roomRates.length === 0 ? (
          <div style={{ padding: "48px 16px", textAlign: "center", color: "var(--text-muted)", fontSize: 13.5 }}>
            ยังไม่มีข้อมูลห้องประชุม
          </div>
        ) : (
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
              const shortName = room.name.replace(/^ห้องประชุม\s*/, "").slice(0, 12);
              return (
                <g key={room.name}>
                  <rect
                    x={x}
                    y={y}
                    width={colW}
                    height={Math.max(h, 2)}
                    rx="10"
                    ry="10"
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
                    y={Math.min(y - 7, bPad.top + bPlotH - 10)}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fill="#1A0058"
                  >
                    {room.rate}%
                  </text>
                  <text x={cx} y={barH - 14} textAnchor="middle" fontSize="10.5" fill="#645C7F">
                    {shortName}
                  </text>
                </g>
              );
            })}
          </svg>
        )}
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
