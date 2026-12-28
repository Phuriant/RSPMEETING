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

interface AppContextValue {
  loading: boolean;
  dbConnected: boolean;
  dbError: string | null;
  rooms: RoomInfo[];
  layouts: RoomLayoutInfo[];
  assets: AssetInfo[];
  holidays: Record<string, string>;
  bookings: BookingRecord[];
  users: UserRecord[];
  profile: AdminProfile;
  toastMessage: string | null;
  addBooking: (booking: Omit<BookingRecord, "id" | "status" | "color">) => Promise<string | null>;
  decideBooking: (id: string, status: "Approved" | "Rejected", reason?: string) => Promise<string | null>;
  addUser: (user: Omit<UserRecord, "id" | "avatarColor">) => Promise<string | null>;
  updateUser: (id: string, patch: Partial<Omit<UserRecord, "id">>) => Promise<string | null>;
  deleteUser: (id: string) => Promise<void>;
  updateProfile: (patch: Partial<AdminProfile>) => Promise<void>;
  showToast: (message: string) => void;
  hideToast: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [dbConnected, setDbConnected] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);
  const [rooms, setRooms] = useState<RoomInfo[]>([]);
  const [layouts, setLayouts] = useState<RoomLayoutInfo[]>([]);
  const [assets, setAssets] = useState<AssetInfo[]>([]);
  const [holidays, setHolidays] = useState<Record<string, string>>({});
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [users, setUsers] = useState<UserRecord[]>([]);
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
    fetch("/api/bootstrap", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        if (!data?.connected) {
          setDbConnected(false);
          setDbError(data?.error || data?.reason || "ไม่สามารถเชื่อมต่อฐานข้อมูลได้");
          return;
        }
        setDbConnected(true);
        setDbError(null);
        setRooms(Array.isArray(data.rooms) ? data.rooms : []);
        setLayouts(Array.isArray(data.layouts) ? data.layouts : []);
        setAssets(Array.isArray(data.assets) ? data.assets : []);
        setHolidays(data.holidays ?? {});
        setBookings(Array.isArray(data.bookings) ? data.bookings : []);
        const loadedUsers: UserRecord[] = Array.isArray(data.users) ? data.users : [];
        setUsers(loadedUsers);
        const admin = loadedUsers.find((u) => u.role === "Admin");
        if (admin) {
          setProfile({ id: admin.id, name: admin.name, role: "Workspace Admin", email: admin.email });
        }
      })
      .catch((err) => {
        if (!active) return;
        setDbConnected(false);
        setDbError(err instanceof Error ? err.message : "เชื่อมต่อฐานข้อมูลไม่สำเร็จ");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const addBooking = useCallback(
    async (input: Omit<BookingRecord, "id" | "status" | "color">): Promise<string | null> => {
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
    },
    [showToast]
  );

  const decideBooking = useCallback(
    async (id: string, status: "Approved" | "Rejected", reason?: string): Promise<string | null> => {
      const res = await fetch(`/api/bookings/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, reason }),
      });
      const data = await res.json();
      if (!res.ok) return data.error || "ไม่สามารถอัปเดตสถานะได้";
      setBookings((prev) => prev.map((b) => (b.id === id ? { ...b, status } : b)));
      showToast(status === "Approved" ? "อนุมัติการจองเรียบร้อย" : "ไม่อนุมัติการจองเรียบร้อย");
      return null;
    },
    [showToast]
  );

  const addUser = useCallback(
    async (input: Omit<UserRecord, "id" | "avatarColor">): Promise<string | null> => {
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
    },
    [showToast]
  );

  const updateUser = useCallback(
    async (id: string, patch: Partial<Omit<UserRecord, "id">>): Promise<string | null> => {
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
    },
    [showToast]
  );

  const deleteUser = useCallback(
    async (id: string) => {
      const res = await fetch(`/api/users/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!res.ok) {
        showToast("ไม่สามารถลบผู้ใช้ได้");
        return;
      }
      setUsers((prev) => prev.filter((u) => u.id !== id));
      showToast("ลบข้อมูลผู้ใช้เรียบร้อย");
    },
    [showToast]
  );

  const updateProfile = useCallback(
    async (patch: Partial<AdminProfile>) => {
      if (profile.id) {
        const res = await fetch(`/api/users/${encodeURIComponent(profile.id)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: patch.name, email: patch.email }),
        });
        if (!res.ok) {
          showToast("ไม่สามารถอัปเดตโปรไฟล์ได้");
          return;
        }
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
    [profile.id, showToast]
  );

  return (
    <AppContext.Provider
      value={{
        loading,
        dbConnected,
        dbError,
        rooms,
        layouts,
        assets,
        holidays,
        bookings,
        users,
        profile,
        toastMessage,
        addBooking,
        decideBooking,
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
