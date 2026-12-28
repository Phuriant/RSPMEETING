"use client";

import React, { useMemo, useState } from "react";
import { Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { useAppStore, UserRecord } from "@/lib/store";

const FILTER_OPTIONS = [
  { key: "All", label: "ทั้งหมด" },
  { key: "Active", label: "ใช้งานอยู่" },
  { key: "Invited", label: "เชิญแล้ว" },
  { key: "Pending", label: "รออนุมัติ" },
] as const;

const STATUS_TH: Record<string, string> = {
  Active: "ใช้งานอยู่",
  Invited: "เชิญแล้ว",
  Pending: "รออนุมัติ",
};

const ROLE_TH: Record<string, string> = {
  Admin: "ผู้ดูแลระบบ",
  User: "ผู้ใช้งาน",
};

const PAGE_SIZE = 5;

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");
}

export default function UsersPage() {
  const { users, addUser, updateUser, deleteUser } = useAppStore();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<(typeof FILTER_OPTIONS)[number]["key"]>("All");
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserRecord | null>(null);
  const [formName, setFormName] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formRole, setFormRole] = useState<"Admin" | "User">("User");
  const [formStatus, setFormStatus] = useState<"Active" | "Invited" | "Pending">("Active");
  const [formError, setFormError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter((u) => {
      const matchesStatus = statusFilter === "All" || u.status === statusFilter;
      const matchesQuery =
        !q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [users, query, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const openNewUserModal = () => {
    setFormError(null);
    setEditingUser(null);
    setFormName("");
    setFormEmail("");
    setFormRole("User");
    setFormStatus("Invited");
    setModalOpen(true);
  };

  const openEditModal = (u: UserRecord) => {
    setFormError(null);
    setEditingUser(u);
    setFormName(u.name);
    setFormEmail(u.email);
    setFormRole(u.role);
    setFormStatus(u.status);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!formName.trim() || !formEmail.trim()) return;
    const err = editingUser
      ? await updateUser(editingUser.id, {
          name: formName.trim(),
          email: formEmail.trim(),
          role: formRole,
          status: formStatus,
        })
      : await addUser({
          name: formName.trim(),
          email: formEmail.trim(),
          role: formRole,
          status: formStatus,
        });
    if (err) {
      setFormError(err);
      return;
    }
    setModalOpen(false);
  };

  return (
    <>
      <section className="card">
        <div className="toolbar-row">
          <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap", flex: 1 }}>
            <div className="search-wrap">
              <Search size={17} aria-hidden="true" />
              <input
                type="search"
                className="pill-input"
                placeholder="ค้นหาชื่อหรืออีเมล..."
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <div className="filter-pills" role="group" aria-label="กรองตามสถานะผู้ใช้">
              {FILTER_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  className={`filter-pill${statusFilter === opt.key ? " active" : ""}`}
                  onClick={() => {
                    setStatusFilter(opt.key);
                    setPage(1);
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <button type="button" className="btn btn-primary" onClick={openNewUserModal}>
            <Plus size={17} strokeWidth={2.4} />
            <span>เพิ่มผู้ใช้</span>
          </button>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>ชื่อผู้ใช้</th>
                <th>บทบาท</th>
                <th>สถานะ</th>
                <th>อีเมล</th>
                <th>จัดการ</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: "center", color: "var(--text-muted)", padding: 28 }}>
                    ไม่พบผู้ใช้งานที่ตรงกับเงื่อนไข
                  </td>
                </tr>
              ) : (
                pageRows.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <div className="user-row-cell">
                        <div
                          className="avatar"
                          style={{ background: u.avatarColor }}
                          aria-hidden="true"
                        >
                          {getInitials(u.name)}
                        </div>
                        <span style={{ fontWeight: 600, color: "var(--navy)" }}>{u.name}</span>
                      </div>
                    </td>
                    <td>
                      <span className={`role-chip${u.role === "User" ? " user" : ""}`}>
                        {ROLE_TH[u.role] ?? u.role}
                      </span>
                    </td>
                    <td>
                      <span className={`status-badge ${u.status.toLowerCase()}`}>
                        {STATUS_TH[u.status] ?? u.status}
                      </span>
                    </td>
                    <td style={{ color: "var(--text-muted)" }}>{u.email}</td>
                    <td>
                      <div className="action-btns">
                        <button
                          type="button"
                          className="icon-action-btn delete"
                          onClick={() => deleteUser(u.id)}
                          aria-label={`ลบ ${u.name}`}
                          title="ลบ"
                        >
                          <Trash2 size={15} />
                        </button>
                        <button
                          type="button"
                          className="icon-action-btn edit"
                          onClick={() => openEditModal(u)}
                          aria-label={`แก้ไข ${u.name}`}
                          title="แก้ไข"
                        >
                          <Pencil size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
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

      {modalOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="userModalTitle">
          <div className="modal-card">
            <div className="modal-header">
              <h2 className="modal-title" id="userModalTitle">
                {editingUser ? "แก้ไขผู้ใช้งาน" : "เพิ่มผู้ใช้งานใหม่"}
              </h2>
              <button
                type="button"
                className="modal-close"
                onClick={() => setModalOpen(false)}
                aria-label="ปิด"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSave} className="modal-body">
              <div className="mini-field">
                <label htmlFor="u-name">ชื่อ-นามสกุล</label>
                <input
                  id="u-name"
                  className="pill-input"
                  placeholder="ชื่อ-นามสกุล"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  required
                />
              </div>
              <div className="mini-field">
                <label htmlFor="u-email">อีเมล</label>
                <input
                  id="u-email"
                  type="email"
                  className="pill-input"
                  placeholder="name@meetspace.io"
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  required
                />
              </div>
              <div className="mini-field">
                <label htmlFor="u-role">บทบาท</label>
                <select
                  id="u-role"
                  className="pill-select"
                  value={formRole}
                  onChange={(e) => setFormRole(e.target.value as "Admin" | "User")}
                >
                  <option value="Admin">ผู้ดูแลระบบ (Admin)</option>
                  <option value="User">ผู้ใช้งาน (User)</option>
                </select>
              </div>
              <div className="mini-field">
                <label htmlFor="u-status">สถานะ</label>
                <select
                  id="u-status"
                  className="pill-select"
                  value={formStatus}
                  onChange={(e) =>
                    setFormStatus(e.target.value as "Active" | "Invited" | "Pending")
                  }
                >
                  <option value="Active">ใช้งานอยู่</option>
                  <option value="Invited">เชิญแล้ว</option>
                  <option value="Pending">รออนุมัติ</option>
                </select>
              </div>
              {formError && <div className="field-error" role="alert">{formError}</div>}
              <div className="modal-footer">
                <button type="button" className="btn btn-ghost" onClick={() => setModalOpen(false)}>
                  ยกเลิก
                </button>
                <button type="submit" className="btn btn-navy">
                  {editingUser ? "บันทึกการเปลี่ยนแปลง" : "สร้างผู้ใช้งาน"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
