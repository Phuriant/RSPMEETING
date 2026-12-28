"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  DoorOpen,
  Users,
  Presentation,
  UserCheck,
  Phone,
  Target,
  Building,
  Landmark,
  MonitorSpeaker,
  LayoutTemplate,
  StickyNote,
  Check,
  ChevronDown,
  Search,
} from "lucide-react";
import { RoomInfo, useAppStore } from "@/lib/store";
import { formatIsoDate, isoToDMY, parseDMYToIso } from "@/lib/calendar";
import { DateTimeSchedulePicker } from "@/components/DateTimeSchedulePicker";

type FloorFilterKey = "all" | "LG" | "G" | "F1" | "F2" | "F3" | "UNASSIGNED";

interface RoomGroupSpec {
  key: Exclude<FloorFilterKey, "all">;
  label: string;
  shortLabel: string;
  color: string;
  bg: string;
  match: (r: RoomInfo) => boolean;
}

function normFloor(floor: string): string {
  return floor.trim().toUpperCase();
}

const ROOM_GROUPS: RoomGroupSpec[] = [
  {
    key: "LG",
    label: "ชั้น LG",
    shortLabel: "ชั้น LG",
    color: "#7C3AED",
    bg: "#F3E8FF",
    match: (r: RoomInfo) => ["LG", "ชั้น LG"].includes(normFloor(r.floor)),
  },
  {
    key: "G",
    label: "ชั้น G",
    shortLabel: "ชั้น G",
    color: "#D97706",
    bg: "#FEF3C7",
    match: (r: RoomInfo) => ["G", "FLOOR G", "ชั้น G"].includes(normFloor(r.floor)),
  },
  {
    key: "F1",
    label: "ชั้น 1",
    shortLabel: "ชั้น 1",
    color: "#2563EB",
    bg: "#DBEAFE",
    match: (r: RoomInfo) => ["1", "FLOOR 1", "ชั้น 1"].includes(normFloor(r.floor)),
  },
  {
    key: "F2",
    label: "ชั้น 2",
    shortLabel: "ชั้น 2",
    color: "#0D9488",
    bg: "#CCFBF1",
    match: (r: RoomInfo) => ["2", "FLOOR 2", "ชั้น 2"].includes(normFloor(r.floor)),
  },
  {
    key: "F3",
    label: "ชั้น 3",
    shortLabel: "ชั้น 3",
    color: "#DB2777",
    bg: "#FCE7F3",
    match: (r: RoomInfo) => ["3", "FLOOR 3", "ชั้น 3"].includes(normFloor(r.floor)),
  },
  {
    key: "UNASSIGNED",
    label: "ยังไม่ระบุชั้น",
    shortLabel: "ยังไม่ระบุชั้น",
    color: "#645C7F",
    bg: "#F1F5F9",
    match: () => true,
  },
];

function getRoomGroup(room: RoomInfo): RoomGroupSpec {
  return ROOM_GROUPS.find((g) => g.match(room)) ?? ROOM_GROUPS[ROOM_GROUPS.length - 1];
}

function getRoomFloorBadge(_room: RoomInfo, group: RoomGroupSpec): string {
  return group.shortLabel;
}

const USED_FOR_OPTIONS = [
  "ประชุมภายใน",
  "นำเสนองานลูกค้า",
  "อบรม / Workshop",
  "ประชุมผู้บริหาร",
  "สัมมนา",
  "ประชุมรวมองค์กร",
];

const DEPARTMENT_OPTIONS = [
  "ฝ่ายปฏิบัติการ",
  "ฝ่ายวิศวกรรม / ไอที",
  "ฝ่ายออกแบบผลิตภัณฑ์",
  "ฝ่ายการเงินและบัญชี",
  "ฝ่ายขายและการตลาด",
  "ฝ่ายทรัพยากรบุคคล",
  "ฝ่ายจัดซื้อ",
  "หน่วยงานภายนอก",
];

const EQUIPMENT_OPTIONS = [
  "Projector",
  "Whiteboard",
  "Video Conference",
  "Microphone",
  "TV Screen",
  "Coffee Break",
];

const TABLE_STYLE_OPTIONS = [
  "Boardroom",
  "Classroom",
  "Theater",
  "U-Shape",
  "Banquet",
];

export default function NewBookingPage() {
  const router = useRouter();
  const { addBooking, rooms, layouts, assets } = useAppStore();
  const [submitting, setSubmitting] = useState(false);

  const [roomId, setRoomId] = useState("");
  const [roomPickerOpen, setRoomPickerOpen] = useState(false);
  const [roomQuery, setRoomQuery] = useState("");
  const [sizeFilter, setSizeFilter] = useState<FloorFilterKey>("all");
  const roomPickerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (roomPickerRef.current && !roomPickerRef.current.contains(e.target as Node)) {
        setRoomPickerOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, []);

  const selectedRoom = useMemo(
    () => rooms.find((r) => r.id === roomId) ?? null,
    [rooms, roomId]
  );

  const selectedRoomGroup = useMemo(
    () => (selectedRoom ? getRoomGroup(selectedRoom) : null),
    [selectedRoom]
  );

  const groupedRooms = useMemo(() => {
    const q = roomQuery.trim().toLowerCase();
    const filtered = q
      ? rooms.filter(
          (r) =>
            r.name.toLowerCase().includes(q) ||
            r.id.toLowerCase().includes(q) ||
            r.floor.toLowerCase().includes(q) ||
            (r.description ?? "").toLowerCase().includes(q)
        )
      : rooms;

    const assigned = new Set<string>();
    return ROOM_GROUPS.map((g) => {
      const items = filtered.filter((r) => !assigned.has(r.id) && g.match(r));
      items.forEach((r) => assigned.add(r.id));
      return { ...g, items };
    }).filter((g) => g.items.length > 0 && (sizeFilter === "all" || g.key === sizeFilter));
  }, [rooms, roomQuery, sizeFilter]);
  const [participants, setParticipants] = useState("");
  const [conferenceName, setConferenceName] = useState("");
  const [coordinator, setCoordinator] = useState("");
  const [telephone, setTelephone] = useState("");
  const [usedFor, setUsedFor] = useState("");
  const [department, setDepartment] = useState("");
  const [organization, setOrganization] = useState("");
  const todayDmy = useMemo(() => isoToDMY(formatIsoDate(new Date())), []);
  const [startDate, setStartDate] = useState(todayDmy);
  const [startTime, setStartTime] = useState("08:30");
  const [endDate, setEndDate] = useState(todayDmy);
  const [endTime, setEndTime] = useState("12:00");
  const [equipment, setEquipment] = useState<string[]>(["Projector"]);
  const [tableStyle, setTableStyle] = useState("");
  const [other, setOther] = useState("");
  const [error, setError] = useState<string | null>(null);

  const toggleEquipment = (item: string) => {
    setEquipment((prev) =>
      prev.includes(item) ? prev.filter((e) => e !== item) : [...prev, item]
    );
  };

  const availableTableStyles = (() => {
    const forRoom = layouts.filter((l) => l.roomId === roomId).map((l) => l.style);
    return forRoom.length > 0 ? forRoom : TABLE_STYLE_OPTIONS;
  })();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!roomId || !conferenceName.trim() || !participants || !coordinator.trim()) {
      setError("กรุณากรอกข้อมูลที่จำเป็นให้ครบถ้วน (ชื่อห้อง, จำนวนผู้เข้าร่วม, ชื่อการประชุม, ชื่อผู้ประสานงาน)");
      return;
    }

    const startIso = parseDMYToIso(startDate);
    const endIso = parseDMYToIso(endDate);
    if (!startIso || !endIso) {
      setError("รูปแบบวันที่ไม่ถูกต้อง กรุณากรอกเป็น DD/MM/YYYY เช่น 16/01/2026");
      return;
    }
    if (endIso < startIso || (endIso === startIso && endTime <= startTime)) {
      setError("วันและเวลาสิ้นสุดต้องมากกว่าวันและเวลาเริ่มต้น");
      return;
    }

    setSubmitting(true);
    const errMsg = await addBooking({
      roomId,
      title: conferenceName.trim(),
      participants: Number(participants),
      coordinator: coordinator.trim(),
      telephone: telephone.trim() || "-",
      usedFor: usedFor || "Internal Meeting",
      department: department || "Operations",
      organization: organization.trim() || "MeetSpace HQ",
      startDate: startIso,
      endDate: endIso,
      startTime,
      endTime,
      equipment,
      tableStyle: tableStyle || availableTableStyles[0] || "Boardroom",
      other: other.trim(),
    });
    setSubmitting(false);
    if (errMsg) {
      setError(errMsg);
      return;
    }

    router.push("/");
  };

  return (
    <form className="card" onSubmit={handleSubmit} noValidate>
      <div className="booking-form-grid">
        {/* 1. Room name (Grouped Searchable Picker) */}
        <div className="field-group">
          <div className="field-label-row">
            <span className="field-icon" aria-hidden="true"><DoorOpen size={16} /></span>
            <span className="field-label">ชื่อห้องประชุม<span className="req-star">*</span></span>
          </div>
          <div className="room-picker" ref={roomPickerRef}>
            <button
              type="button"
              id="roomName"
              className={`pill-input room-picker-trigger${selectedRoom ? "" : " placeholder"}`}
              onClick={() => setRoomPickerOpen((o) => !o)}
              aria-expanded={roomPickerOpen}
              aria-haspopup="listbox"
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 8, overflow: "hidden", minWidth: 0 }}>
                {selectedRoom && selectedRoomGroup ? (
                  <>
                    <span
                      className="room-size-badge"
                      style={{ background: selectedRoomGroup.bg, color: selectedRoomGroup.color }}
                    >
                      {getRoomFloorBadge(selectedRoom, selectedRoomGroup)}
                    </span>
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {selectedRoom.name}
                      {selectedRoom.capacity > 1 ? ` · ${selectedRoom.capacity} ที่นั่ง` : ""}
                    </span>
                  </>
                ) : (
                  "ชื่อห้อง"
                )}
              </span>
              <ChevronDown size={17} style={{ flexShrink: 0, color: "var(--text-muted)" }} />
            </button>

            {roomPickerOpen && (
              <div className="room-picker-menu" role="listbox" aria-label="เลือกห้องประชุม">
                <div className="room-picker-search">
                  <Search size={15} style={{ color: "var(--text-muted)", flexShrink: 0 }} />
                  <input
                    type="text"
                    placeholder="ค้นหาชื่อห้อง, รหัสห้อง หรือชั้น..."
                    value={roomQuery}
                    onChange={(e) => setRoomQuery(e.target.value)}
                    autoFocus
                  />
                </div>

                <div className="room-size-tabs" role="group" aria-label="กรองตามชั้น">
                  <button
                    type="button"
                    className={`room-size-tab${sizeFilter === "all" ? " active" : ""}`}
                    onClick={() => setSizeFilter("all")}
                  >
                    ทั้งหมด
                  </button>
                  {ROOM_GROUPS.filter((g) => g.key !== "UNASSIGNED" || rooms.some((r) => !r.floor.trim())).map((g) => (
                    <button
                      key={g.key}
                      type="button"
                      className={`room-size-tab${sizeFilter === g.key ? " active" : ""}`}
                      onClick={() => setSizeFilter(g.key)}
                    >
                      <span
                        className="size-dot"
                        style={{ background: sizeFilter === g.key ? "#FFFFFF" : g.color }}
                      />
                      <span>{g.shortLabel}</span>
                    </button>
                  ))}
                </div>

                <div className="room-picker-list">
                  {groupedRooms.length === 0 ? (
                    <div style={{ padding: "14px 12px", fontSize: 13, color: "var(--text-muted)", textAlign: "center" }}>
                      ไม่พบห้องที่ค้นหา
                    </div>
                  ) : (
                    groupedRooms.map((group) => (
                      <div key={group.key}>
                        <div
                          className="room-picker-group-label"
                          style={{ background: group.bg, color: group.color }}
                        >
                          <span className="room-picker-group-left">
                            <span className="size-dot" style={{ background: group.color }} />
                            <span>{group.label}</span>
                          </span>
                          <span>{group.items.length} ห้อง</span>
                        </div>
                        {group.items.map((room) => (
                          <button
                            key={room.id}
                            type="button"
                            role="option"
                            aria-selected={room.id === roomId}
                            className={`room-picker-option${room.id === roomId ? " selected" : ""}`}
                            style={{ borderLeftColor: group.color }}
                            onClick={() => {
                              setRoomId(room.id);
                              setRoomPickerOpen(false);
                              setRoomQuery("");
                            }}
                          >
                            <div className="room-picker-option-top">
                              <span className="room-picker-option-name" style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                                <span className="size-dot" style={{ background: room.accent }} />
                                <span>{room.name}</span>
                              </span>
                              <span className="room-picker-badges">
                                <span
                                  className="room-size-badge"
                                  style={{ background: group.bg, color: group.color }}
                                >
                                  {getRoomFloorBadge(room, group)}
                                </span>
                                {room.capacity > 1 && (
                                  <span className="room-picker-cap">{room.capacity} ที่นั่ง</span>
                                )}
                              </span>
                            </div>
                            {room.description && (
                              <span className="room-picker-option-desc">{room.description}</span>
                            )}
                          </button>
                        ))}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
          {selectedRoom?.description && (
            <div className="room-selected-hint">{selectedRoom.description}</div>
          )}
        </div>

        {/* 2. Number of participants */}
        <div className="field-group">
          <label className="field-label-row" htmlFor="participants">
            <span className="field-icon" aria-hidden="true"><Users size={16} /></span>
            <span className="field-label">จำนวนผู้เข้าร่วม<span className="req-star">*</span></span>
          </label>
          <input
            id="participants"
            type="number"
            min={1}
            max={200}
            className="pill-input"
            placeholder="จำนวนผู้เข้าร่วม"
            value={participants}
            onChange={(e) => setParticipants(e.target.value)}
            required
          />
        </div>

        {/* 3. Conference name */}
        <div className="field-group">
          <label className="field-label-row" htmlFor="conferenceName">
            <span className="field-icon" aria-hidden="true"><Presentation size={16} /></span>
            <span className="field-label">ชื่อการประชุม<span className="req-star">*</span></span>
          </label>
          <input
            id="conferenceName"
            type="text"
            className="pill-input"
            placeholder="ชื่อการประชุม"
            value={conferenceName}
            onChange={(e) => setConferenceName(e.target.value)}
            required
          />
        </div>

        {/* 4. Coordinator name */}
        <div className="field-group">
          <label className="field-label-row" htmlFor="coordinator">
            <span className="field-icon" aria-hidden="true"><UserCheck size={16} /></span>
            <span className="field-label">ชื่อผู้ประสานงาน<span className="req-star">*</span></span>
          </label>
          <input
            id="coordinator"
            type="text"
            className="pill-input"
            placeholder="ชื่อผู้ประสานงาน"
            value={coordinator}
            onChange={(e) => setCoordinator(e.target.value)}
            required
          />
        </div>

        {/* 5. Telephone number */}
        <div className="field-group">
          <label className="field-label-row" htmlFor="telephone">
            <span className="field-icon" aria-hidden="true"><Phone size={16} /></span>
            <span className="field-label">เบอร์โทรศัพท์</span>
          </label>
          <input
            id="telephone"
            type="tel"
            className="pill-input"
            placeholder="เบอร์โทรศัพท์"
            value={telephone}
            onChange={(e) => setTelephone(e.target.value)}
          />
        </div>

        {/* 6. Used for */}
        <div className="field-group">
          <label className="field-label-row" htmlFor="usedFor">
            <span className="field-icon" aria-hidden="true"><Target size={16} /></span>
            <span className="field-label">วัตถุประสงค์การใช้งาน</span>
          </label>
          <select
            id="usedFor"
            className="pill-select"
            value={usedFor}
            onChange={(e) => setUsedFor(e.target.value)}
          >
            <option value="">วัตถุประสงค์การใช้งาน</option>
            {USED_FOR_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>{opt}</option>
            ))}
          </select>
        </div>

        {/* 7. Department used */}
        <div className="field-group">
          <label className="field-label-row" htmlFor="department">
            <span className="field-icon" aria-hidden="true"><Building size={16} /></span>
            <span className="field-label">แผนกที่ใช้งาน</span>
          </label>
          <select
            id="department"
            className="pill-select"
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
          >
            <option value="">แผนกที่ใช้งาน</option>
            {DEPARTMENT_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>{opt}</option>
            ))}
          </select>
        </div>

        {/* 8. Name of your organization */}
        <div className="field-group">
          <label className="field-label-row" htmlFor="organization">
            <span className="field-icon" aria-hidden="true"><Landmark size={16} /></span>
            <span className="field-label">ชื่อหน่วยงาน / องค์กร</span>
          </label>
          <input
            id="organization"
            type="text"
            className="pill-input"
            placeholder="ชื่อหน่วยงาน / องค์กร"
            value={organization}
            onChange={(e) => setOrganization(e.target.value)}
          />
        </div>

        {/* 9 & 10. Start & End date/time (24h Thai Schedule Picker) */}
        <DateTimeSchedulePicker
          startDate={startDate}
          startTime={startTime}
          endDate={endDate}
          endTime={endTime}
          onChangeStartDate={setStartDate}
          onChangeStartTime={setStartTime}
          onChangeEndDate={setEndDate}
          onChangeEndTime={setEndTime}
        />

        {/* 11. Equipment (multi-select) */}
        <div className="field-group">
          <div className="field-label-row">
            <span className="field-icon" aria-hidden="true"><MonitorSpeaker size={16} /></span>
            <span className="field-label">อุปกรณ์ที่ต้องการ</span>
          </div>
          <div className="equipment-picker" role="group" aria-label="Equipment multi-select">
            {assets.map((asset) => {
              const selected = equipment.includes(asset.title);
              return (
                <button
                  key={asset.tag}
                  type="button"
                  onClick={() => toggleEquipment(asset.title)}
                  className={`equip-chip${selected ? " selected" : ""}`}
                  aria-pressed={selected}
                >
                  {selected && <Check size={13} strokeWidth={2.6} aria-hidden="true" />}
                  <span>{asset.title}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 12. Table setting style */}
        <div className="field-group">
          <label className="field-label-row" htmlFor="tableStyle">
            <span className="field-icon" aria-hidden="true"><LayoutTemplate size={16} /></span>
            <span className="field-label">รูปแบบการจัดโต๊ะ</span>
          </label>
          <select
            id="tableStyle"
            className="pill-select"
            value={tableStyle}
            onChange={(e) => setTableStyle(e.target.value)}
          >
            <option value="">รูปแบบการจัดโต๊ะ</option>
            {availableTableStyles.map((opt) => (
              <option key={opt} value={opt}>{opt}</option>
            ))}
          </select>
        </div>

        {/* 13. Other */}
        <div className="field-group full-span">
          <label className="field-label-row" htmlFor="other">
            <span className="field-icon" aria-hidden="true"><StickyNote size={16} /></span>
            <span className="field-label">อื่นๆ / หมายเหตุ</span>
          </label>
          <textarea
            id="other"
            className="pill-textarea"
            placeholder="อื่นๆ / หมายเหตุเพิ่มเติม"
            value={other}
            onChange={(e) => setOther(e.target.value)}
          />
        </div>
      </div>

      {error && (
        <div className="field-error" role="alert" style={{ marginTop: 14 }}>
          {error}
        </div>
      )}

      <div className="form-actions">
        <button type="button" className="btn btn-ghost" onClick={() => router.push("/")}>
          ยกเลิก
        </button>
        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? "กำลังบันทึก..." : "บันทึกการจอง"}
        </button>
      </div>
    </form>
  );
}
