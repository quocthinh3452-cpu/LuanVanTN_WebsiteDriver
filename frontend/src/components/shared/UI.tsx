"use client";
import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Search,
  Plus,
  X,
  Check,
  AlertTriangle,
  Pencil,
  Trash2,
  Eye,
  MoveRight,
  Ban,
  RotateCcw,
  FileDown,
  ClipboardCheck,
  MessageSquare,
  Clock,
  Send,
  CheckCircle2,
  XCircle,
  Download,
  UserRound,
  Settings2,
  Star,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { money, dt, bookingStatus, vehicleStatus } from "@/lib/rules";
import type { Booking, Vehicle } from "@/lib/types";

export const Logo = ({ light = false }: { light?: boolean }) => (
  <Link className={"logo " + (light ? "light" : "")} href="/">
    <span className="logo-mark">TN</span>
    <span className="logo-word">
      DRIVE<small>RENTAL & MOBILITY</small>
    </span>
  </Link>
);

export const Button = ({
  children,
  onClick,
  type = "button",
  secondary = false,
  disabled = false,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  type?: "button" | "submit";
  secondary?: boolean;
  disabled?: boolean;
}) => (
  <button
    type={type}
    className={"btn " + (secondary ? "btn-secondary" : "")}
    onClick={onClick}
    disabled={disabled}
  >
    {children}
  </button>
);

export const Heading = ({
  eyebrow,
  title,
  desc,
  actions,
}: {
  eyebrow?: string;
  title: string;
  desc?: string;
  actions?: React.ReactNode;
}) => (
  <div className="page-head">
    <div>
      {eyebrow && <span className="eyebrow">{eyebrow}</span>}
      <h1>{title}</h1>
      {desc && <p>{desc}</p>}
    </div>
    {actions && <div className="head-actions">{actions}</div>}
  </div>
);

export const Panel = ({
  title,
  subtitle,
  children,
  action,
  className = "",
}: {
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) => (
  <section className={"panel " + className}>
    {(title || action) && (
      <div className="panel-head">
        <div>
          {title && <h2>{title}</h2>}
          {subtitle && <p>{subtitle}</p>}
        </div>
        {action}
      </div>
    )}
    {children}
  </section>
);

export const Field = ({
  label,
  name,
  type = "text",
  required = false,
  placeholder,
  defaultValue,
  min,
  max,
  step,
  readOnly = false,
  inputMode,
  maxLength,
  pattern,
  title,
  autoComplete,
  onInput,
}: {
  label: string;
  name: string;
  type?: string;
  required?: boolean;
  placeholder?: string;
  defaultValue?: string | number;
  min?: string | number;
  max?: string | number;
  step?: string;
  readOnly?: boolean;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
  maxLength?: number;
  pattern?: string;
  title?: string;
  autoComplete?: string;
  onInput?: React.FormEventHandler<HTMLInputElement>;
}) => (
  <label className="field">
    <span>
      {label}
      {required && <b> *</b>}
    </span>
    <input
      name={name}
      type={type}
      required={required}
      placeholder={placeholder || "Nhập " + label.toLowerCase()}
      defaultValue={defaultValue}
      min={min}
      max={max}
      step={step}
      readOnly={readOnly}
      inputMode={inputMode}
      maxLength={maxLength}
      pattern={pattern}
      title={title}
      autoComplete={autoComplete}
      onInput={onInput}
    />
  </label>
);

export const Select = ({
  label,
  name,
  options,
  defaultValue,
  required = false,
  placeholder,
}: {
  label: string;
  name: string;
  options: Array<{ value: string; label: string }>;
  defaultValue?: string;
  required?: boolean;
  placeholder?: string;
}) => (
  <label className="field">
    <span>
      {label}
      {required && <b> *</b>}
    </span>
    <select
      name={name}
      defaultValue={defaultValue ?? (placeholder !== undefined ? "" : undefined)}
      required={required}
    >
      {placeholder !== undefined && (
        <option value="" disabled>
          {placeholder}
        </option>
      )}
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  </label>
);


export const Textarea = ({
  label,
  name,
  required = false,
  defaultValue,
  placeholder,
}: {
  label: string;
  name: string;
  required?: boolean;
  defaultValue?: string;
  placeholder?: string;
}) => (
  <label className="field">
    <span>
      {label}
      {required && <b> *</b>}
    </span>
    <textarea
      name={name}
      required={required}
      defaultValue={defaultValue}
      placeholder={placeholder || "Nhập " + label.toLowerCase()}
    />
  </label>
);

export function Upload({
  label,
  name,
  required = false,
  multiple = false,
  accept = ".jpg,.jpeg,.png",
  currentUrl,
}: {
  label: string;
  name: string;
  required?: boolean;
  multiple?: boolean;
  accept?: string;
  currentUrl?: string;
}) {
  const [previews, setPreviews] = useState<string[]>([]),
    [invalid, setInvalid] = useState("");
  useEffect(
    () => () => {
      previews.forEach((url) => URL.revokeObjectURL(url));
    },
    [previews]
  );
  return (
    <label className="field">
      <span>
        {label}
        {required && <b> *</b>}
      </span>
      <input
        name={name}
        type="file"
        accept={accept}
        required={required}
        multiple={multiple}
        onChange={(e) => {
          const files = Array.from(e.currentTarget.files || []);
          const bad =
            files.length > 5 ||
            files.some(
              (f) => !["image/jpeg", "image/png"].includes(f.type) || f.size > 5 * 1024 * 1024 || !f.size
            );
          e.currentTarget.setCustomValidity(bad ? "Chỉ nhận tối đa 5 ảnh JPG/PNG dưới 5MB." : "");
          setInvalid(bad ? "Ảnh không hợp lệ" : "");
          setPreviews(bad ? [] : files.map((f) => URL.createObjectURL(f)));
        }}
      />
      <small>
        JPG/PNG · tối đa 5MB mỗi ảnh{multiple ? " · tối đa 5 ảnh" : ""}.
      </small>
      {invalid && <small role="alert">{invalid}</small>}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {(previews.length ? previews : currentUrl?.startsWith("https://") ? [currentUrl] : []).map((url) => (
          <img
            key={url}
            src={url}
            alt="Ảnh xem trước"
            style={{ width: 100, height: 80, objectFit: "contain", borderRadius: 6 }}
          />
        ))}
      </div>
    </label>
  );
}

export const Pill = ({
  children,
  tone = "blue",
}: {
  children: React.ReactNode;
  tone?: "blue" | "green" | "orange" | "red" | "gray";
}) => <span className={"pill " + tone}>{children}</span>;

export const Notice = ({
  children,
  type = "info",
}: {
  children: React.ReactNode;
  type?: "info" | "warning" | "success" | "error";
}) => (
  <div className={"notice " + type} role={type === "error" || type === "warning" ? "alert" : undefined}>
    {type === "error" ? <XCircle size={19} /> : type === "warning" ? <AlertTriangle size={19} /> : <Check size={19} />}
    <div>{children}</div>
  </div>
);

export const Empty = ({ title = "Chưa có dữ liệu", desc }: { title?: string; desc?: string }) => (
  <div className="empty">
    <Search size={28} />
    <b>{title}</b>
    {desc && <p>{desc}</p>}
  </div>
);

export const VehicleCard = ({ vehicle, onPick }: { vehicle: Vehicle; onPick: (id: string) => void }) => (
  <article className="car-card">
    <div className="car-photo">
      {vehicle.image?.trim() ? (
        <img
          src={vehicle.image}
          alt={"Ảnh xe " + vehicle.name}
          onError={(e) => {
            e.currentTarget.style.display = "none";
          }}
        />
      ) : (
        <div className="vehicle-photo-empty">Chưa có ảnh xe</div>
      )}
      <span className="available">Xe đang hiển thị</span>
    </div>
    <div className="car-detail">
      <div className="car-title">
        <h3>{vehicle.name}</h3>
      </div>
      <p>
        {vehicle.seats} chỗ · {vehicle.category} · {vehicle.brand}
      </p>
      <small>Biển số: {vehicle.plate}</small>
      <div className="car-bottom">
        <div>
          <b>{money(vehicle.pricePerDay)}</b>
          <small> / ngày</small>
        </div>
        <Button onClick={() => onPick(vehicle.id)}>
          Chi tiết <ArrowRight size={16} />
        </Button>
      </div>
    </div>
  </article>
);

export const BookingBadge = ({ booking }: { booking: Booking }) => (
  <Pill
    tone={
      booking.status === "cancelled"
        ? "red"
        : booking.status === "completed"
          ? "green"
          : booking.status === "holding"
            ? "orange"
            : "blue"
    }
  >
    {bookingStatus[booking.status]}
  </Pill>
);

export const VehicleBadge = ({ vehicle }: { vehicle: Vehicle }) => (
  <Pill
    tone={
      vehicle.status === "ready"
        ? "green"
        : vehicle.status === "maintenance"
          ? "red"
          : vehicle.status === "cleaning"
            ? "orange"
            : "blue"
    }
  >
    {vehicleStatus[vehicle.status]}
  </Pill>
);

export function Pagination({
  page,
  totalItems,
  pageSize = 6,
  unit = "dòng",
  onPageChange,
}: {
  page: number;
  totalItems: number;
  pageSize?: number;
  unit?: string;
  onPageChange: (nextPage: number) => void;
}) {
  if (pageSize <= 0 || totalItems <= pageSize) return null;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const from = (safePage - 1) * pageSize + 1;
  const to = Math.min(safePage * pageSize, totalItems);

  return (
    <div className="tnd-pagination" role="navigation" aria-label="Phân trang">
      <span className="tnd-page-info">
        Hiển thị{" "}
        <b>
          {from}–{to}
        </b>{" "}
        trên tổng <b>{totalItems}</b> {unit}
      </span>
      <div className="tnd-page-controls">
        <button
          type="button"
          className="tnd-page-btn"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
        >
          <ChevronLeft size={16} /> Trước
        </button>
        {Array.from({ length: totalPages }).map((_, i) => {
          const p = i + 1;
          return (
            <button
              key={p}
              type="button"
              className={`tnd-page-num ${p === safePage ? "active" : ""}`}
              onClick={() => onPageChange(p)}
            >
              {p}
            </button>
          );
        })}
        <button
          type="button"
          className="tnd-page-btn"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(safePage + 1)}
        >
          Sau <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
}

export function DataTable({
  headers,
  rows,
  pageSize = 6,
  unit = "dòng",
}: {
  headers: string[];
  rows: React.ReactNode[][];
  pageSize?: number;
  unit?: string;
}) {
  const [page, setPage] = useState(1);
  const totalPages = pageSize > 0 ? Math.max(1, Math.ceil(rows.length / pageSize)) : 1;
  const safePage = Math.min(page, totalPages);
  const visibleRows =
    pageSize > 0 ? rows.slice((safePage - 1) * pageSize, safePage * pageSize) : rows;

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  return (
    <>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              {headers.map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((r, i) => (
              <tr key={(safePage - 1) * Math.max(1, pageSize) + i}>
                {r.map((v, j) => (
                  <td key={j}>{v}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <Empty />}
      </div>
      <Pagination
        page={safePage}
        totalItems={rows.length}
        pageSize={pageSize}
        unit={unit}
        onPageChange={setPage}
      />
    </>
  );
}

export const MetricGrid = ({ items }: { items: { label: string; value: string; detail?: string }[] }) => (
  <div className="metric-grid">
    {items.map((m, i) => (
      <div className="metric" key={m.label}>
        <div className="metric-glyph">{["↗", "✓", "▥", "◷"][i % 4]}</div>
        <span>{m.label}</span>
        <strong>{m.value}</strong>
        {m.detail && <small>{m.detail}</small>}
      </div>
    ))}
  </div>
);

export type ActionName =
  | "add"
  | "edit"
  | "delete"
  | "cancel"
  | "view"
  | "transfer"
  | "lock"
  | "unlock"
  | "download"
  | "approve"
  | "message"
  | "check"
  | "clock"
  | "send"
  | "reset"
  | "profile"
  | "settings"
  | "review";

const actionIcons = {
  add: Plus,
  edit: Pencil,
  delete: Trash2,
  cancel: XCircle,
  view: Eye,
  transfer: MoveRight,
  lock: Ban,
  unlock: RotateCcw,
  download: FileDown,
  approve: ClipboardCheck,
  message: MessageSquare,
  check: CheckCircle2,
  clock: Clock,
  send: Send,
  reset: RotateCcw,
  profile: UserRound,
  settings: Settings2,
  review: Star,
};

export function ActionIcon({
  action,
  label,
  onClick,
  disabled = false,
  showLabel = false,
  destructive = false,
}: {
  action: ActionName;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  showLabel?: boolean;
  destructive?: boolean;
}) {
  const Glyph = actionIcons[action];
  return (
    <button
      type="button"
      className={"action-icon " + (showLabel ? "with-label " : "") + (destructive ? "danger" : "")}
      title={label}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
    >
      <Glyph size={17} strokeWidth={2} />
      {showLabel && <span>{label}</span>}
    </button>
  );
}

export function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const currentClose = useRef(onClose);
  const [modalError, setModalError] = useState("");
  useEffect(() => {
    currentClose.current = onClose;
  }, [onClose]);
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") currentClose.current();
    };
    const onErr = (e: Event) => {
      const msg = (e as CustomEvent<string>).detail || "";
      setModalError(msg);
      contentRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    };
    const onOk = () => setModalError("");
    window.addEventListener("keydown", onKey);
    window.addEventListener("tndrive:modal-error", onErr);
    window.addEventListener("tndrive:form-success", onOk);
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("tndrive:modal-error", onErr);
      window.removeEventListener("tndrive:form-success", onOk);
    };
  }, []);
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <div>
            <span className="modal-kicker">TN DRIVE · THAO TÁC</span>
            <h2>{title}</h2>
          </div>
          <button ref={closeRef} type="button" className="icon-button" onClick={onClose} aria-label="Đóng cửa sổ">
            <X size={20} />
          </button>
        </div>
        <div
          ref={contentRef}
          className="modal-content"
          onSubmitCapture={() => setModalError("")}
          onInputCapture={() => {
            if (modalError) setModalError("");
          }}
          onChangeCapture={() => {
            if (modalError) setModalError("");
          }}
          onInvalidCapture={(e) => {
            e.preventDefault();
            const el = e.target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
            const firstInvalid = el.form?.querySelector(":invalid") as HTMLElement | null;
            if (firstInvalid && firstInvalid !== el) return;
            setModalError(el.validationMessage || "Vui lòng nhập đầy đủ và đúng định dạng thông tin bắt buộc (*).");
            contentRef.current?.scrollTo({ top: 0, behavior: "smooth" });
            el.focus();
          }}
        >
          {modalError && <Notice type="error">{modalError}</Notice>}
          {children}
        </div>
      </div>
    </div>
  );
}

export function FormPopup({
  title,
  trigger,
  description,
  children,
  open,
  onOpenChange,
  kind = "add",
  disabled = false,
  inline = false,
}: {
  title: string;
  trigger: string;
  description?: string;
  children: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  kind?: "add" | "edit" | "settings";
  disabled?: boolean;
  inline?: boolean;
}) {
  const [localOpen, setLocalOpen] = useState(false);
  const shown = open === undefined ? localOpen : open;
  const change = (v: boolean) => {
    if (open === undefined) setLocalOpen(v);
    onOpenChange?.(v);
  };
  const changeRef = useRef(change);
  useEffect(() => {
    changeRef.current = change;
  });
  useEffect(() => {
    if (!shown) return;
    const saved = () => changeRef.current(false);
    window.addEventListener("tndrive:form-success", saved);
    return () => window.removeEventListener("tndrive:form-success", saved);
  }, [shown]);
  const Glyph = kind === "edit" ? Pencil : kind === "settings" ? Settings2 : Plus;
  const btn = (
    <button
      type="button"
      className="btn popup-create-btn"
      onClick={() => change(true)}
      disabled={disabled}
    >
      <Glyph size={17} />
      {trigger}
    </button>
  );

  if (inline) {
    return (
      <>
        {btn}
        {shown && (
          <Modal title={title} onClose={() => change(false)}>
            {children}
          </Modal>
        )}
      </>
    );
  }

  return (
    <div className="form-popup-launch">
      <div className="form-popup-row">
        <div className="form-popup-copy">
          <p>{description || "Thông tin được chỉnh sửa trong cửa sổ riêng để trang quản lý gọn và dễ theo dõi."}</p>
        </div>
        {btn}
      </div>
      {shown && (
        <Modal title={title} onClose={() => change(false)}>
          {children}
        </Modal>
      )}
    </div>
  );
}

export const FormActions = ({
  label = "Lưu thông tin",
  onCancel,
  disabled = false,
}: {
  label?: string;
  onCancel?: () => void;
  disabled?: boolean;
}) => (
  <div className="form-actions">
    {onCancel && (
      <Button secondary onClick={onCancel}>
        Hủy
      </Button>
    )}
    <Button type="submit" disabled={disabled}>
      <Check size={17} />
      {label}
    </Button>
  </div>
);


export const formatBooking = (b: Booking) => `${b.id} · ${dt(b.start)} – ${dt(b.end)}`;
