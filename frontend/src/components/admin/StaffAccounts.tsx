"use client";
import { inform } from "../shared/dialog";
import { useState, useMemo, type FormEvent } from "react";
import { tnDriveApi } from "@/lib/api";
import { useStore } from "../shared/Store";
import type { Person, Role } from "@/lib/types";
import { useScope, str, opt } from "../shared/helpers";
import {
  Button,
  Modal,
  Panel,
  Field,
  Select,
  Notice,
  Pill,
  DataTable,
  FormActions,
  FormPopup,
  ActionIcon,
} from "../shared/UI";
import { makeId, nowValue, phoneValid } from "@/lib/rules";

type StaffPerson = Person & {
  lockReason?: string;
  lockedBy?: string;
  lockedByName?: string;
  lockedAt?: string;
  status?: string;
};

function roleLabel(role: string): string {
  if (role === "admin") return "ADMIN";
  if (role === "manager") return "QUẢN LÝ";
  return "NHÂN VIÊN";
}

function formatDateTime(value?: string): string {
  if (!value) return "—";
  const normalized = value.includes("T") ? value : value.replace(" ", "T");
  const d = new Date(normalized);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleString("vi-VN");
}

function generateTempPassword(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
}

function normalizeAccountSearch(text: string) {
  return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/\s+/g, " ").trim();
}

const filterStyle = {
  height: 36, padding: "0 10px", border: "1px solid var(--line)", borderRadius: 8,
  background: "white", color: "var(--ink)", maxWidth: "100%",
};

export function StaffAccounts() {
  const { db, mutate, toast, command } = useScope("admin");
  const { authHeader } = useStore();

  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<Person | null>(null);
  const [lockingTarget, setLockingTarget] = useState<Person | null>(null);
  const [unlockingTarget, setUnlockingTarget] = useState<StaffPerson | null>(null);
  const [resetTarget, setResetTarget] = useState<Person | null>(null);
  const [revealed, setRevealed] = useState<{ name: string; password: string } | null>(null);
  const [revealBusy, setRevealBusy] = useState(false);

  const [status, setStatus] = useState<"all" | "active" | "locked">("all");
  const [roleFilter, setRoleFilter] = useState("all");
  const [branchFilter, setBranchFilter] = useState("all");
  const [query, setQuery] = useState("");
  const keyword = normalizeAccountSearch(query);
  const pageKey = JSON.stringify([status, roleFilter, branchFilter, keyword]);
  const { activeStaff, lockedStaff } = useMemo(() => {
    const activeStaff: Person[] = [];
    const lockedStaff: StaffPerson[] = [];
    const digits = keyword.replace(/[\s().+-]/g, "");
    for (const person of db.people) {
      if (person.role === "customer" || (roleFilter !== "all" && person.role !== roleFilter)) continue;
      if (branchFilter !== "all" && person.branchId !== branchFilter) continue;
      const phoneMatch = digits && (person.phone || "").replace(/\D/g, "").includes(digits);
      if (keyword && !normalizeAccountSearch(person.name || "").includes(keyword) && !phoneMatch) continue;
      if (person.active) activeStaff.push(person);
      else lockedStaff.push(person);
    }
    return { activeStaff, lockedStaff };
  }, [db.people, roleFilter, branchFilter, keyword]);

  const filters = [
    { key: "all", label: "Tất cả", count: activeStaff.length + lockedStaff.length },
    { key: "active", label: "Hoạt động", count: activeStaff.length },
    { key: "locked", label: "Tạm khóa", count: lockedStaff.length },
  ] as const;

  async function reveal(p: Person) {
    if (!authHeader || revealBusy) return;
    setRevealBusy(true);
    setRevealed(null);
    try {
      const value = await tnDriveApi.initialPassword(authHeader, Number(p.id.replace(/^u/, "")));
      setRevealed({ name: p.name, password: value.password });
    } catch (e) {
      toast(e instanceof Error ? e.message : "Không thể xem mật khẩu tạm", "bad");
    } finally {
      setRevealBusy(false);
    }
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form),
      name = str(f, "name"),
      phone = str(f, "phone"),
      role = str(f, "role") as Role,
      branchId = str(f, "branch");
    if (!name || !phoneValid(phone)) {
      toast("Họ tên hoặc số điện thoại sai định dạng.", "bad");
      return;
    }
    if (db.people.some((p) => p.phone === phone)) {
      toast("Số điện thoại đã tồn tại.", "bad");
      return;
    }
    const password = generateTempPassword(),
      person: Person = {
        id: makeId("ACC"),
        name,
        phone,
        password,
        role,
        branchId,
        active: true,
        createdAt: nowValue(),
        licenseClass: role === "staff" ? str(f, "licenseClass") : undefined,
      };
    if (!(await mutate((d) => ({ ...d, people: [person, ...d.people] })))) return;
    toast("Đã cấp tài khoản nội bộ.");
    await inform("MẬT KHẨU TẠM CỦA " + name + ": " + password + "\nGửi riêng cho nhân sự và yêu cầu đổi mật khẩu.");
    form.reset();
    setCreateOpen(false);
  }

  async function confirmResetPassword() {
    if (!resetTarget || !command) return;
    const password = generateTempPassword();
    const ok = await command("employee-reset-password", { id: resetTarget.id, password });
    if (!ok) return;
    setResetTarget(null);
    toast(`Đã cấp lại mật khẩu tạm cho ${resetTarget.name}.`);
    setRevealed({ name: resetTarget.name, password });
  }

  async function confirmLock(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!lockingTarget) return;
    if (lockingTarget.role === "admin") {
      toast("Không thể khóa tài khoản quản trị tại đây.", "bad");
      return;
    }
    const f = new FormData(e.currentTarget);
    const reason = str(f, "reason").trim();
    if (!reason) {
      toast("Vui lòng nhập lý do khóa tài khoản.", "bad");
      return;
    }

    const ok = await mutate((d) => ({
      ...d,
      people: d.people.map((x) =>
        x.id === lockingTarget.id ? { ...x, active: false, lockReason: reason } : x,
      ),
    }));

    if (ok) {
      toast(`Đã khóa tạm tài khoản ${lockingTarget.name}.`);
      setLockingTarget(null);
    }
  }

  async function confirmUnlock(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!unlockingTarget) return;

    const ok = await mutate((d) => ({
      ...d,
      people: d.people.map((x) =>
        x.id === unlockingTarget.id ? { ...x, active: true, lockReason: "" } : x,
      ),
    }));

    if (ok) {
      toast(`Đã gỡ khóa tài khoản ${unlockingTarget.name}.`);
      setUnlockingTarget(null);
    }
  }

  async function edit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editing) return;
    const f = new FormData(e.currentTarget);
    const next: Person = {
      ...editing,
      name: str(f, "name"),
      role: str(f, "role") as Role,
      branchId: str(f, "branch"),
      licenseClass: str(f, "licenseClass"),
    };
    if (await mutate((d) => ({ ...d, people: d.people.map((x) => (x.id === next.id ? next : x)) }))) {
      toast("Đã cập nhật nhân sự.");
      setEditing(null);
    }
  }

  return (
    <>
      <div
        role="group"
        aria-label="Lọc tài khoản nội bộ"
        style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", marginBottom: 16 }}
      >
        {filters.map(({ key, label, count }) => (
          <button
            key={key}
            type="button"
            aria-pressed={status === key}
            className={status === key ? "btn" : "btn btn-secondary"}
            style={{ minHeight: 36, padding: "6px 12px", fontSize: 14 }}
            onClick={() => setStatus(key)}
          >
            {label} ({count})
          </button>
        ))}
        <select aria-label="Vai trò" value={roleFilter} style={filterStyle} onChange={(e) => setRoleFilter(e.target.value)}>
          <option value="all">Tất cả vai trò</option>
          <option value="admin">Admin</option>
          <option value="manager">Quản lý</option>
          <option value="staff">Nhân viên</option>
        </select>
        <select aria-label="Chi nhánh" value={branchFilter} style={filterStyle} onChange={(e) => setBranchFilter(e.target.value)}>
          <option value="all">Tất cả chi nhánh</option>
          {db.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
        <input
          type="search"
          aria-label="Tìm theo tên hoặc số điện thoại"
          placeholder="Tên hoặc số điện thoại"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          style={{ ...filterStyle, flex: "1 1 220px", minWidth: 0 }}
        />
      </div>
      {status !== "locked" && (
        <Panel
          title={`Tài khoản nội bộ đang hoạt động (${activeStaff.length})`}
          subtitle="Admin có thể xem mật khẩu cấp ban đầu (nếu chưa đổi) hoặc cấp lại mật khẩu tạm mới."
          action={
            <FormPopup
              inline
              open={createOpen}
              onOpenChange={setCreateOpen}
              title="Tạo tài khoản nhân viên / quản lý"
              trigger="Thêm nhân sự"
            >
              <form onSubmit={submit} className="form-grid">
                <Field name="name" label="Họ và tên" required />
                <Field
    name="licenseClass"
    label="Hạng GPLX cá nhân (nếu có)"
  />
                <Field name="phone" label="Số điện thoại" required />
                <Select
                  name="role"
                  label="Vai trò"
                  options={[
                    { value: "staff", label: "Nhân viên" },
                    { value: "manager", label: "Quản lý" },
                  ]}
                />
                <Select name="branch" label="Chi nhánh" options={opt(db.branches.filter((b) => b.active))} />
                <FormActions label="Cấp phát tài khoản" />
              </form>
            </FormPopup>
          }
        >
          <DataTable
            key={pageKey}
            unit="nhân sự"
            headers={["Nhân sự", "SĐT", "Vai trò", "Chi nhánh", "Trạng thái", "Mật khẩu cấp ban đầu", "Thao tác"]}
            rows={activeStaff.map((p) => [
              <b key={p.id}>{p.name}</b>,
              p.phone,
              roleLabel(p.role),
              db.branches.find((b) => b.id === p.branchId)?.name || "—",
              <Pill key={p.id} tone="green">
                Hoạt động
              </Pill>,
              p.role === "admin" ? "—" : p.hasInitialPassword ? "Có thể xem" : "Không khả dụng",
              <div key={p.id} className="row-actions">
                {p.hasInitialPassword && (
                  <ActionIcon
                    action="view"
                    label="Xem mật khẩu cấp ban đầu"
                    disabled={revealBusy}
                    onClick={() => reveal(p)}
                  />
                )}
                {p.role !== "admin" && (
                  <Button secondary onClick={() => setResetTarget(p)}>
                    Cấp lại MK
                  </Button>
                )}
                <ActionIcon
                  action="edit"
                  label="Sửa nhân sự"
                  disabled={p.role === "admin"}
                  onClick={() => setEditing(p)}
                />
                <ActionIcon
                  action="lock"
                  label="Khóa tạm tài khoản"
                  disabled={p.role === "admin"}
                  onClick={() => setLockingTarget(p)}
                />
              </div>,
            ])}
          />
        </Panel>
      )}

      {status !== "active" && (
        <Panel
          title={`Tài khoản nhân viên đang tạm khóa (${lockedStaff.length})`}
          subtitle="Dữ liệu nhân viên bị khóa vẫn được giữ nguyên (không xóa) để tra cứu và gỡ khóa khi cần."
        >
          <DataTable
            key={pageKey}
            unit="nhân sự"
            headers={[
              "Nhân sự",
              "SĐT",
              "Vai trò",
              "Chi nhánh",
              "GPLX",
              "Lý do khóa",
              "Người khóa",
              "Ngày khóa",
              "Trạng thái",
              "Thao tác",
            ]}
            rows={lockedStaff.map((p) => [
              <b key={p.id}>{p.name}</b>,
              p.phone,
              roleLabel(p.role),
              db.branches.find((b) => b.id === p.branchId)?.name || "—",
              p.licenseClass || "—",
              <span key={p.id}>{p.lockReason || "Chưa lưu lý do"}</span>,
              p.lockedByName || "—",
              formatDateTime(p.lockedAt),
              <Pill key={p.id} tone="red">
                Tạm khóa
              </Pill>,
              <div key={p.id} className="row-actions">
                <ActionIcon action="unlock" label="Gỡ khóa tài khoản" onClick={() => setUnlockingTarget(p)} />
              </div>,
            ])}
          />
        </Panel>
      )}

      {revealed && (
        <Modal title={"Mật khẩu tạm: " + revealed.name} onClose={() => setRevealed(null)}>
          <p>
            <code>{revealed.password}</code>
          </p>
          <Notice type="warning">Chỉ gửi riêng cho nhân sự và yêu cầu đổi mật khẩu sau khi đăng nhập.</Notice>
          <Button onClick={() => setRevealed(null)}>Đóng</Button>
        </Modal>
      )}

      {resetTarget && (
        <Modal title={"Cấp lại mật khẩu: " + resetTarget.name} onClose={() => setResetTarget(null)}>
          <div className="form-grid">
            <Notice type="warning">
              Hệ thống sẽ tạo mật khẩu tạm mới cho <b>{resetTarget.phone}</b> ({roleLabel(resetTarget.role)}). Mật
              khẩu cũ sẽ không còn hiệu lực.
            </Notice>
            <div className="row-actions">
              <Button type="button" secondary onClick={() => setResetTarget(null)}>
                Hủy
              </Button>
              <Button type="button" onClick={confirmResetPassword}>
                Xác nhận cấp lại
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {editing && (
        <Modal title="Cập nhật tài khoản nội bộ" onClose={() => setEditing(null)}>
          <form onSubmit={edit} className="form-grid">
            <Field name="name" label="Họ tên" defaultValue={editing.name} required />
            <Select
              name="role"
              label="Vai trò"
              defaultValue={editing.role}
              options={[
                { value: "staff", label: "Nhân viên" },
                { value: "manager", label: "Quản lý" },
              ]}
            />
            <Select name="branch" label="Chi nhánh" defaultValue={editing.branchId} options={opt(db.branches)} />
            <Field name="licenseClass" label="GPLX đã xác minh" defaultValue={editing.licenseClass} />
            <Button type="submit">Lưu thay đổi</Button>
          </form>
        </Modal>
      )}

      {lockingTarget && (
        <Modal title={"Khóa tạm tài khoản: " + lockingTarget.name} onClose={() => setLockingTarget(null)}>
          <form onSubmit={confirmLock} className="form-grid">
            <Notice type="warning">
              Tài khoản <b>{lockingTarget.phone}</b> ({roleLabel(lockingTarget.role)}) sẽ bị ngắt quyền đăng nhập và
              chuyển xuống bảng <b>Tài khoản nhân viên đang tạm khóa</b>. Dữ liệu không bị xóa.
            </Notice>
            <Field
              name="reason"
              label="Lý do khóa tài khoản"
              placeholder="Ví dụ: Nghỉ việc, tạm đình chỉ công tác..."
              required
            />
            <div className="row-actions">
              <Button type="button" onClick={() => setLockingTarget(null)}>
                Hủy
              </Button>
              <Button type="submit">Xác nhận khóa tạm</Button>
            </div>
          </form>
        </Modal>
      )}

      {unlockingTarget && (
        <Modal title={"Gỡ khóa tài khoản: " + unlockingTarget.name} onClose={() => setUnlockingTarget(null)}>
          <form onSubmit={confirmUnlock} className="form-grid">
            <Notice>
              Khôi phục quyền đăng nhập cho <b>{unlockingTarget.phone}</b>.
              {unlockingTarget.lockReason ? ` Lý do khóa trước đó: "${unlockingTarget.lockReason}".` : ""}
              {unlockingTarget.lockedByName ? ` Người khóa: ${unlockingTarget.lockedByName}.` : ""}
              {unlockingTarget.lockedAt ? ` Lúc: ${formatDateTime(unlockingTarget.lockedAt)}.` : ""}
            </Notice>
            <div className="row-actions">
              <Button type="button" onClick={() => setUnlockingTarget(null)}>
                Hủy
              </Button>
              <Button type="submit">Xác nhận gỡ khóa</Button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
