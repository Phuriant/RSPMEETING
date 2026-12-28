"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutGrid,
  CalendarPlus,
  ClipboardList,
  Users,
  BarChart3,
  UserCog,
  LogOut,
  ChevronLeft,
  ArrowLeft,
  Plus,
  Check,
  X,
  Building2,
} from "lucide-react";
import { useAppStore } from "@/lib/store";

interface PageMeta {
  title: string;
  backHref?: string;
  primaryAction?: { label: string; href: string };
}

function getPageMeta(pathname: string): PageMeta {
  if (pathname === "/bookings/new") {
    return { title: "New Booking", backHref: "/" };
  }
  if (pathname === "/my-bookings") {
    return {
      title: "My Booking",
      primaryAction: { label: "New Booking", href: "/bookings/new" },
    };
  }
  if (pathname === "/users") {
    return { title: "Manage users" };
  }
  if (pathname === "/reports") {
    return { title: "Room Utilization Report" };
  }
  return {
    title: "Room Management Dashboard",
    primaryAction: { label: "New Booking", href: "/bookings/new" },
  };
}

function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { dbConnected, profile, updateProfile, toastMessage, hideToast, showToast } = useAppStore();
  const [collapsed, setCollapsed] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [editName, setEditName] = useState(profile.name);
  const [editEmail, setEditEmail] = useState(profile.email);

  const meta = getPageMeta(pathname);

  const navItems = [
    { href: "/", label: "Dashboard", icon: LayoutGrid },
    { href: "/bookings/new", label: "Bookings", icon: CalendarPlus },
    { href: "/my-bookings", label: "My Bookings", icon: ClipboardList },
    { href: "/users", label: "User", icon: Users },
    { href: "/reports", label: "Reports", icon: BarChart3 },
  ];

  const openProfileModal = () => {
    setEditName(profile.name);
    setEditEmail(profile.email);
    setProfileOpen(true);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editName.trim() || !editEmail.trim()) return;
    updateProfile({ name: editName.trim(), email: editEmail.trim() });
    setProfileOpen(false);
  };

  return (
    <div className={`app-shell${collapsed ? " sidebar-collapsed" : ""}`}>
      <aside className="sidebar" aria-label="Main navigation">
        <div className="sidebar-top">
          <Link href="/" className="brand">
            <div className="brand-mark" aria-hidden="true">
              <Building2 size={21} strokeWidth={2} />
            </div>
            <div className="brand-text">
              <span className="brand-title">Meeting Room</span>
              <span className="brand-sub">Workspace for admins</span>
            </div>
          </Link>
          <button
            type="button"
            className="sidebar-toggle"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            <ChevronLeft size={16} strokeWidth={2.2} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`nav-item${isActive ? " active" : ""}`}
                title={item.label}
              >
                <span className="nav-icon" aria-hidden="true">
                  <Icon size={19} strokeWidth={1.9} />
                </span>
                <span className="nav-label">{item.label}</span>
              </Link>
            );
          })}

          <button
            type="button"
            className="nav-item"
            onClick={openProfileModal}
            title="Edit profile"
          >
            <span className="nav-icon" aria-hidden="true">
              <UserCog size={19} strokeWidth={1.9} />
            </span>
            <span className="nav-label">Edit profile</span>
          </button>
        </nav>

        <div className="sidebar-footer">
          <div className="user-card">
            <div className="avatar avatar-navy" aria-hidden="true">
              {initialsOf(profile.name)}
            </div>
            <div className="user-meta">
              <div className="user-name">{profile.name}</div>
              <div className="user-role">
                {profile.role} · {dbConnected ? "Live DB" : "Demo"}
              </div>
            </div>
          </div>
          <button
            type="button"
            className="logout-btn"
            onClick={() => showToast("ออกจากระบบเรียบร้อย")}
            title="Logout"
          >
            <LogOut size={18} strokeWidth={1.9} aria-hidden="true" />
            <span className="nav-label">Logout</span>
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            {meta.backHref && (
              <Link
                href={meta.backHref}
                className="icon-back-btn"
                aria-label="Back to Dashboard"
              >
                <ArrowLeft size={18} strokeWidth={2.2} />
              </Link>
            )}
            <div>
              <h1 className="page-title">{meta.title}</h1>
              <p className="page-subtitle">Meeting Room – Workspace for admins</p>
            </div>
          </div>

          <div className="topbar-actions" id="topbar-actions-slot">
            {meta.primaryAction && (
              <Link href={meta.primaryAction.href} className="btn btn-primary">
                <Plus size={17} strokeWidth={2.4} />
                <span>{meta.primaryAction.label}</span>
              </Link>
            )}
          </div>
        </header>

        <main className="content">{children}</main>
      </div>

      {/* Edit Profile Modal */}
      {profileOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="profileModalTitle">
          <div className="modal-card">
            <div className="modal-header">
              <h2 className="modal-title" id="profileModalTitle">Edit profile</h2>
              <button
                type="button"
                className="modal-close"
                onClick={() => setProfileOpen(false)}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSaveProfile} className="modal-body">
              <div className="mini-field">
                <label htmlFor="profile-name">Full Name</label>
                <input
                  id="profile-name"
                  className="pill-input"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  required
                />
              </div>
              <div className="mini-field">
                <label htmlFor="profile-email">Email</label>
                <input
                  id="profile-email"
                  type="email"
                  className="pill-input"
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  required
                />
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-ghost" onClick={() => setProfileOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-navy">
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Navy Toast */}
      {toastMessage && (
        <div className="toast" role="status" aria-live="polite">
          <span className="toast-icon" aria-hidden="true">
            <Check size={15} strokeWidth={2.8} />
          </span>
          <span className="toast-message">{toastMessage}</span>
          <button
            type="button"
            className="toast-close"
            onClick={hideToast}
            aria-label="Close notification"
          >
            <X size={15} strokeWidth={2.2} />
          </button>
        </div>
      )}
    </div>
  );
}
