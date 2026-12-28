"use client";

import React, { createContext, useContext, useState, useCallback, useRef, useEffect } from "react";
import { CalendarEvent } from "./calendar";

export interface RoomInfo {
  id: string;
  name: string;
  floor: string;
  roomNumber: string;
  capacity: number;
  accent: string;
  description?: string;
}

export interface RoomLayoutInfo {
  roomId: string;
  style: string;
  seats: number;
}

export interface AssetInfo {
  tag: string;
  title: string;
}

export interface BookingRecord extends CalendarEvent {
  roomId: string;
  participants: number;
  coordinator: string;
  telephone: string;
  usedFor: string;
  department: string;
  organization: string;
  equipment: string[];
  tableStyle: string;
  other: string;
}

export interface UserRecord {
  id: string;
  name: string;
  role: "Admin" | "User";
  status: "Active" | "Invited" | "Pending";
  email: string;
  avatarColor: string;
}

export interface AdminProfile {
  id?: string;
  name: string;
  role: string;
  email: string;
}

export const ROOMS: RoomInfo[] = [
  { id: "r1", name: "Grand Sapphire Hall", floor: "Floor 5", roomNumber: "Room 501", capacity: 40, accent: "#2563EB" },
  { id: "r2", name: "Orchid Executive", floor: "Floor 4", roomNumber: "Room 402", capacity: 16, accent: "#7C3AED" },
  { id: "r3", name: "Lotus Studio", floor: "Floor 3", roomNumber: "Room 305", capacity: 12, accent: "#0D9488" },
  { id: "r4", name: "Skyline Boardroom", floor: "Floor 8", roomNumber: "Room 801", capacity: 24, accent: "#EA580C" },
  { id: "r5", name: "Jasmine Pod", floor: "Floor 2", roomNumber: "Room 204", capacity: 8, accent: "#DB2777" },
  { id: "r6", name: "Emerald Auditorium", floor: "Floor 6", roomNumber: "Room 601", capacity: 60, accent: "#16A34A" },
];

export const HOLIDAYS: Record<string, string> = {
  "2026-01-01": "วันขึ้นปีใหม่",
};

const DEFAULT_ASSETS: AssetInfo[] = [
  { tag: "PROJECTOR_01", title: "Projector" },
  { tag: "WHITEBOARD", title: "Whiteboard" },
  { tag: "VIDEO_CONF", title: "Video Conference" },
  { tag: "MIC_WIRELESS_01", title: "Microphone" },
  { tag: "TV_55", title: "TV Screen" },
  { tag: "HDMI_CABLE", title: "สาย HDMI" },
];

const INITIAL_BOOKINGS: BookingRecord[] = [
  {
    id: "b1",
    roomId: "r1",
    title: "Q1 Executive Kickoff",
    startDate: "2026-01-05",
    endDate: "2026-01-07",
    startTime: "09:00",
    endTime: "12:00",
    status: "Approved",
    color: "#2563EB",
    participants: 28,
    coordinator: "Fedir Davydov",
    telephone: "081-234-5678",
    usedFor: "Executive Briefing",
    department: "Operations",
    organization: "MeetSpace HQ",
    equipment: ["Projector", "Video Conference", "Microphone"],
    tableStyle: "Boardroom",
    other: "Coffee break at 10:30",
  },
  {
    id: "b2",
    roomId: "r2",
    title: "Design System Review",
    startDate: "2026-01-08",
    endDate: "2026-01-09",
    startTime: "13:30",
    endTime: "16:00",
    status: "Pending",
    color: "#D97706",
    participants: 12,
    coordinator: "Nattapong S.",
    telephone: "089-555-0192",
    usedFor: "Workshop",
    department: "Product Design",
    organization: "MeetSpace HQ",
    equipment: ["TV Screen", "Whiteboard"],
    tableStyle: "U-Shape",
    other: "",
  },
  {
    id: "b3",
    roomId: "r4",
    title: "Annual Budget Planning",
    startDate: "2026-01-12",
    endDate: "2026-01-14",
    startTime: "10:00",
    endTime: "15:00",
    status: "Approved",
    color: "#7C3AED",
    participants: 18,
    coordinator: "Siriporn K.",
    telephone: "082-901-4421",
    usedFor: "Internal Meeting",
    department: "Finance",
    organization: "MeetSpace HQ",
    equipment: ["Projector", "Microphone"],
    tableStyle: "Boardroom",
    other: "",
  },
  {
    id: "b4",
    roomId: "r3",
    title: "Product Sprint Sync",
    startDate: "2026-01-15",
    endDate: "2026-01-15",
    startTime: "09:30",
    endTime: "11:00",
    status: "Approved",
    color: "#0D9488",
    participants: 10,
    coordinator: "Fedir Davydov",
    telephone: "081-234-5678",
    usedFor: "Internal Meeting",
    department: "Engineering",
    organization: "MeetSpace HQ",
    equipment: ["Whiteboard", "TV Screen"],
    tableStyle: "Classroom",
    other: "",
  },
  {
    id: "b5",
    roomId: "r5",
    title: "Client Onboarding Call",
    startDate: "2026-01-15",
    endDate: "2026-01-16",
    startTime: "14:00",
    endTime: "15:30",
    status: "Pending",
    color: "#DB2777",
    participants: 6,
    coordinator: "Ploychompoo W.",
    telephone: "086-312-9901",
    usedFor: "Client Presentation",
    department: "Sales",
    organization: "Siam Cloud Co.",
    equipment: ["Video Conference"],
    tableStyle: "Boardroom",
    other: "",
  },
  {
    id: "b6",
    roomId: "r6",
    title: "Town Hall 2026",
    startDate: "2026-01-19",
    endDate: "2026-01-21",
    startTime: "13:00",
    endTime: "17:00",
    status: "Approved",
    color: "#16A34A",
    participants: 55,
    coordinator: "Fedir Davydov",
    telephone: "081-234-5678",
    usedFor: "Town Hall",
    department: "Human Resources",
    organization: "MeetSpace HQ",
    equipment: ["Projector", "Microphone"],
    tableStyle: "Theater",
    other: "Livestream setup required",
  },
  {
    id: "b7",
    roomId: "r2",
    title: "Security Audit Briefing",
    startDate: "2026-01-22",
    endDate: "2026-01-23",
    startTime: "10:00",
    endTime: "12:00",
    status: "Pending",
    color: "#EA580C",
    participants: 14,
    coordinator: "Kittisak P.",
    telephone: "085-441-7720",
    usedFor: "Training",
    department: "IT Security",
    organization: "MeetSpace HQ",
    equipment: ["Projector", "Whiteboard"],
    tableStyle: "U-Shape",
    other: "",
  },
  {
    id: "b8",
    roomId: "r3",
    title: "Vendor Contract Negotiation",
    startDate: "2026-01-26",
    endDate: "2026-01-27",
    startTime: "15:00",
    endTime: "17:00",
    status: "Rejected",
    color: "#DC2626",
    participants: 8,
    coordinator: "Somchai T.",
    telephone: "084-210-3345",
    usedFor: "Client Presentation",
    department: "Procurement",
    organization: "MeetSpace HQ",
    equipment: ["TV Screen"],
    tableStyle: "Boardroom",
    other: "Room under maintenance",
  },
  {
    id: "b9",
    roomId: "r4",
    title: "Engineering Architecture Day",
    startDate: "2026-01-28",
    endDate: "2026-01-30",
    startTime: "09:00",
    endTime: "16:30",
    status: "Approved",
    color: "#2563EB",
    participants: 22,
    coordinator: "Fedir Davydov",
    telephone: "081-234-5678",
    usedFor: "Workshop",
    department: "Engineering",
    organization: "MeetSpace HQ",
    equipment: ["Projector", "Whiteboard"],
    tableStyle: "Classroom",
    other: "",
  },
];

const INITIAL_USERS: UserRecord[] = [
  { id: "u1", name: "Fedir Davydov", role: "Admin", status: "Active", email: "fedir.davydov@meetspace.io", avatarColor: "#1A0058" },
  { id: "u2", name: "Siriporn Kanjana", role: "Admin", status: "Active", email: "siriporn.k@meetspace.io", avatarColor: "#2563EB" },
  { id: "u3", name: "Nattapong Srisai", role: "User", status: "Active", email: "nattapong.s@meetspace.io", avatarColor: "#7C3AED" },
  { id: "u4", name: "Ploychompoo Wattana", role: "User", status: "Invited", email: "ploy.w@meetspace.io", avatarColor: "#DB2777" },
  { id: "u5", name: "Kittisak Phanich", role: "User", status: "Pending", email: "kittisak.p@meetspace.io", avatarColor: "#EA580C" },
  { id: "u6", name: "Ananya Chaiyasit", role: "Admin", status: "Active", email: "ananya.c@meetspace.io", avatarColor: "#0D9488" },
  { id: "u7", name: "Somchai Thongdee", role: "User", status: "Pending", email: "somchai.t@meetspace.io", avatarColor: "#16A34A" },
  { id: "u8", name: "Pimchanok Rattana", role: "User", status: "Invited", email: "pimchanok.r@meetspace.io", avatarColor: "#4F46E5" },
];

interface AppContextValue {
  dbConnected: boolean;
  rooms: RoomInfo[];
  layouts: RoomLayoutInfo[];
  assets: AssetInfo[];
  holidays: Record<string, string>;
  bookings: BookingRecord[];
  users: UserRecord[];
  profile: AdminProfile;
  toastMessage: string | null;
  addBooking: (booking: Omit<BookingRecord, "id" | "status" | "color">) => Promise<string | null>;
  addUser: (user: Omit<UserRecord, "id" | "avatarColor">) => Promise<string | null>;
  updateUser: (id: string, patch: Partial<Omit<UserRecord, "id">>) => Promise<string | null>;
  deleteUser: (id: string) => Promise<void>;
  updateProfile: (patch: Partial<AdminProfile>) => Promise<void>;
  showToast: (message: string) => void;
  hideToast: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);
const AVATAR_COLORS = ["#1A0058", "#2563EB", "#7C3AED", "#0D9488", "#EA580C", "#DB2777", "#16A34A"];

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [dbConnected, setDbConnected] = useState(false);
  const [rooms, setRooms] = useState<RoomInfo[]>(ROOMS);
  const [layouts, setLayouts] = useState<RoomLayoutInfo[]>([]);
  const [assets, setAssets] = useState<AssetInfo[]>(DEFAULT_ASSETS);
  const [holidays, setHolidays] = useState<Record<string, string>>(HOLIDAYS);
  const [bookings, setBookings] = useState<BookingRecord[]>(INITIAL_BOOKINGS);
  const [users, setUsers] = useState<UserRecord[]>(INITIAL_USERS);
  const [profile, setProfile] = useState<AdminProfile>({
    name: "Fedir Davydov",
    role: "Workspace Admin",
    email: "fedir.davydov@meetspace.io",
  });
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hideToast = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setToastMessage(null);
  }, []);

  const showToast = useCallback((message: string) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setToastMessage(message);
    timerRef.current = setTimeout(() => setToastMessage(null), 5000);
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/bootstrap")
      .then((res) => res.json())
      .then((data) => {
        if (!active || !data?.connected) return;
        setDbConnected(true);
        if (Array.isArray(data.rooms) && data.rooms.length > 0) setRooms(data.rooms);
        if (Array.isArray(data.layouts)) setLayouts(data.layouts);
        if (Array.isArray(data.assets) && data.assets.length > 0) setAssets(data.assets);
        if (data.holidays && Object.keys(data.holidays).length > 0) setHolidays(data.holidays);
        if (Array.isArray(data.bookings)) setBookings(data.bookings);
        if (Array.isArray(data.users)) {
          setUsers(data.users);
          const admin = data.users.find((u: UserRecord) => u.role === "Admin");
          if (admin) {
            setProfile({ id: admin.id, name: admin.name, role: "Workspace Admin", email: admin.email });
          }
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const addBooking = useCallback(
    async (input: Omit<BookingRecord, "id" | "status" | "color">): Promise<string | null> => {
      if (dbConnected) {
        const res = await fetch("/api/bookings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
        });
        const data = await res.json();
        if (!res.ok) return data.error || "ไม่สามารถบันทึกข้อมูลได้";
        setBookings((prev) => [data.booking, ...prev]);
        showToast("บันทึกข้อมูลเสร็จสิ้น");
        return null;
      }

      const room = rooms.find((r) => r.id === input.roomId);
      const next: BookingRecord = {
        ...input,
        id: `b-${Date.now()}`,
        status: "Pending",
        color: room?.accent ?? "#2563EB",
      };
      setBookings((prev) => [next, ...prev]);
      showToast("บันทึกข้อมูลเสร็จสิ้น");
      return null;
    },
    [dbConnected, rooms, showToast]
  );

  const addUser = useCallback(
    async (input: Omit<UserRecord, "id" | "avatarColor">): Promise<string | null> => {
      if (dbConnected) {
        const res = await fetch("/api/users", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
        });
        const data = await res.json();
        if (!res.ok) return data.error || "ไม่สามารถเพิ่มผู้ใช้ได้";
        setUsers((prev) => [data.user, ...prev]);
        showToast("บันทึกข้อมูลเสร็จสิ้น");
        return null;
      }

      const next: UserRecord = {
        ...input,
        id: `u-${Date.now()}`,
        avatarColor: AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
      };
      setUsers((prev) => [next, ...prev]);
      showToast("บันทึกข้อมูลเสร็จสิ้น");
      return null;
    },
    [dbConnected, showToast]
  );

  const updateUser = useCallback(
    async (id: string, patch: Partial<Omit<UserRecord, "id">>): Promise<string | null> => {
      if (dbConnected) {
        const res = await fetch(`/api/users/${encodeURIComponent(id)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        });
        const data = await res.json();
        if (!res.ok) return data.error || "ไม่สามารถอัปเดตผู้ใช้ได้";
        setUsers((prev) => prev.map((u) => (u.id === id ? data.user : u)));
        showToast("บันทึกข้อมูลเสร็จสิ้น");
        return null;
      }

      setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, ...patch } : u)));
      showToast("บันทึกข้อมูลเสร็จสิ้น");
      return null;
    },
    [dbConnected, showToast]
  );

  const deleteUser = useCallback(
    async (id: string) => {
      if (dbConnected) {
        const res = await fetch(`/api/users/${encodeURIComponent(id)}`, { method: "DELETE" });
        if (!res.ok) {
          showToast("ไม่สามารถลบผู้ใช้ได้");
          return;
        }
      }
      setUsers((prev) => prev.filter((u) => u.id !== id));
      showToast("ลบข้อมูลผู้ใช้เรียบร้อย");
    },
    [dbConnected, showToast]
  );

  const updateProfile = useCallback(
    async (patch: Partial<AdminProfile>) => {
      if (dbConnected && profile.id) {
        await fetch(`/api/users/${encodeURIComponent(profile.id)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: patch.name, email: patch.email }),
        });
        setUsers((prev) =>
          prev.map((u) =>
            u.id === profile.id
              ? { ...u, name: patch.name ?? u.name, email: patch.email ?? u.email }
              : u
          )
        );
      }
      setProfile((prev) => ({ ...prev, ...patch }));
      showToast("บันทึกข้อมูลเสร็จสิ้น");
    },
    [dbConnected, profile.id, showToast]
  );

  return (
    <AppContext.Provider
      value={{
        dbConnected,
        rooms,
        layouts,
        assets,
        holidays,
        bookings,
        users,
        profile,
        toastMessage,
        addBooking,
        addUser,
        updateUser,
        deleteUser,
        updateProfile,
        showToast,
        hideToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useAppStore(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useAppStore must be used inside AppProvider");
  return ctx;
}
