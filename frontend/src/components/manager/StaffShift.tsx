"use client";
//file này chứa các thành phần giao diện người dùng cho vai trò quản lý chi nhánh trong hệ thống.
// Nó định nghĩa các màn hình khác nhau mà quản lý có thể truy cập, bao gồm tổng quan chi nhánh, quản lý nhân viên, 
// phân công nhiệm vụ, thông tin chi nhánh, quản lý xe, lịch bảo dưỡng, hợp đồng và hóa đơn, doanh thu, voucher,
import { useEffect, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Download, Plus } from "lucide-react";
import { askConfirm } from "../shared/dialog";
import { useScope } from "../shared/helpers";
import { ActionIcon, Panel, DataTable, Modal, Notice } from "../shared/UI";
import { AttendanceDialog, PlanDialog, previous } from "./ShiftDialogs";
import { days, hours, localMinute, monthBounds, monthLines, phase, showTime, stamp, summarize } from "@/lib/shiftAttendance";
import { exportMonth } from "@/lib/shiftExport";
import { saveOffice } from "@/lib/office";
import type { Shift } from "@/lib/types";
import "./shift.css";

const tabs = ["Lịch phân ca", "Xác nhận công", "Bảng công nhân viên"] as const;
const pending = "Chờ xác nhận";
const nameOf = (s: Shift) => `${s.personName || "Nhân viên"} · ${s.personId}`;

export function ManagerShifts() {
  const { db, branchId, bookings, command, toast } = useScope("manager");
  const [now, setNow] = useState(() => Date.now());
  const [chosenMonth, setMonth] = useState("");
  const [person, setPerson] = useState("");
  const [status, setStatus] = useState("");
  const [tab, setTab] = useState<number>(0);
  const [plan, setPlan] = useState<{ edit?: Shift } | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [approval, setApproval] = useState<Shift[]>([]);
  const [detail, setDetail] = useState("");
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const timer = window.setInterval(tick, 15000);
    window.addEventListener("focus", tick);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", tick); };
  }, []);
  const currentMonth = localMinute(now).slice(0, 7);
  const month = chosenMonth || currentMonth;
  const { first, next } = monthBounds(month);
  const branch = db.branches.find(b => b.id === branchId)?.name || branchId;
  const names = new Map(db.people.filter(p => p.branchId === branchId && p.role === "staff").map(p => [p.id, p.name]));
  const all = db.shifts.filter(s => s.branchId === branchId);
  for (const s of all) if (s.personName) names.set(s.personId, s.personName);
  const lines = monthLines(all.filter(s => !person || s.personId === person), month, now);
  const list = lines.filter(r => r.planned > 0 && (!status || r.status === status));
  const ended = list.filter(r => stamp(r.s.end) <= now);
  const waiting = ended.filter(r => r.status === pending).map(r => r.s);
  const picked = waiting.filter(s => selected.includes(s.id));
  const currentFirst = monthBounds(currentMonth).first;
  const previousPending = all.filter(s => stamp(s.end) <= currentFirst && phase(s, now) === pending)
    .sort((a, b) => stamp(b.end) - stamp(a.end));
  const summary = summarize(lines);
  const drill = summary.find(r => r.id === detail);
  const due = lines.filter(r => r.status === pending).length;
  const [year, number] = month.split("-");
  const label = `${number}/${year}`;

  function go(value: string) {
    if (!/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(value) || value > "9998-12") return;
    setMonth(value === currentMonth ? "" : value);
    setSelected([]);
    setDetail("");
  }
  function view(index: number) {
    setTab(index);
    setSelected([]);
    setStatus("");
  }
  function duties(s: Shift) {
    const covers = (time: string) => stamp(s.start) <= stamp(time) && stamp(time) < stamp(s.end);
    return bookings.filter(b => (!b.branchId || b.branchId === branchId)
      && ["deposited", "kyc-approved", "rented"].includes(b.status))
      .flatMap(b => [
        ...(b.assignedStaffId === s.personId && b.status !== "rented" && covers(b.start) ? [`Giao #${b.id}`] : []),
        ...(b.returnStaffId === s.personId && covers(b.end) ? [`Thu xe #${b.id}`] : []),
      ]);
  }
  async function remove(s: Shift) {
    if (command && await askConfirm(`Xóa ca ${showTime(s.start)} của ${nameOf(s)}?`)
      && await command("shift-delete", { ...previous(s), branchId })) toast("Đã xóa ca trực.");
  }
  async function download() {
    if (due && !await askConfirm(`Còn ${due} ca chờ xác nhận. Các ca này chưa được tính công. Xuất bảng tạm tính?`)) return;
    saveOffice(`Bang-cong-${branchId}-${month}${person ? "-" + person : ""}.xlsx`, exportMonth(branch, month, lines));
  }

  return <div className="tn-shift">
    <div className="panel tn-shift-tools">
      <div className="tn-shift-tabs" role="group" aria-label="Chức năng phân ca">
        {tabs.map((name, i) => <button key={name} type="button" aria-pressed={tab === i} onClick={() => view(i)}>
          {name}{i === 1 && due > 0 ? ` (${due})` : ""}
        </button>)}
      </div>
      <div className="tn-shift-filters">
        <div className="tn-month">
          <button aria-label="Tháng trước" onClick={() => go(localMinute(first - 1).slice(0, 7))}><ChevronLeft size={17} /></button>
          <input aria-label="Tháng xem công" type="month" min="1000-01" max="9998-12" value={month} onChange={e => go(e.target.value)} />
          <button aria-label="Tháng sau" onClick={() => go(localMinute(next).slice(0, 7))}><ChevronRight size={17} /></button>
        </div>
        <button className="btn btn-secondary" onClick={() => go(currentMonth)}><CalendarDays size={16} />Tháng này</button>
        <select aria-label="Lọc nhân viên" value={person} onChange={e => { setPerson(e.target.value); setSelected([]); }}>
          <option value="">Tất cả nhân viên</option>
          {Array.from(names).map(([id, name]) => <option key={id} value={id}>{name} · {id}</option>)}
        </select>
        {tab !== 2 && <select aria-label="Lọc trạng thái" value={status} onChange={e => { setStatus(e.target.value); setSelected([]); }}>
          <option value="">Tất cả trạng thái</option>
          {[...(tab === 0 ? ["Sắp tới", "Đang trực"] : []), pending, "Đã xác nhận", "Vắng"].map(v => <option key={v}>{v}</option>)}
        </select>}
      </div>
      {previousPending.length > 0 && month === currentMonth && <button className="tn-shift-past" onClick={() => {
        go(localMinute(stamp(previousPending[0].end) - 1).slice(0, 7)); view(1); setStatus(pending); setPerson("");
      }}>Có {previousPending.length} ca từ các tháng trước chưa chốt · Xem tháng gần nhất</button>}
    </div>

    {tab === 0 && <Panel title={`Lịch phân ca tháng ${label} (${list.length})`}
      subtitle={`${branch} · Có thể chọn nhiều nhân viên làm cùng ca. Mỗi người được chấm công riêng.`}
      action={<button className="btn" onClick={() => setPlan({})}><Plus size={17} />Thêm ca trực</button>}>
      <DataTable key={month + person + status} unit="ca" headers={["Nhân viên", "Bắt đầu", "Kết thúc", "Nhiệm vụ", "Trạng thái", "Thao tác"]}
        rows={list.map(({ s, status: state }) => {
          const tasks = duties(s);
          const future = state === "Sắp tới";
          const locked = future && tasks.length > 0;
          return [
            <div key={s.id}>{nameOf(s)}{s.shiftNote && s.shiftNote !== "Ca trực" && <small className="tn-shift-note">{s.shiftNote}</small>}</div>,
            showTime(s.start), showTime(s.end), tasks.join(", ") || "—",
            <span className="tn-shift-state" data-state={state} key={s.id}>{state}</span>,
            locked ? "Đã có nhiệm vụ" : future || state === "Đang trực" ? <div key={s.id} className="row-actions">
              <ActionIcon action="edit" label={future ? "Sửa ca" : "Sửa giờ kết thúc"} onClick={() => setPlan({ edit: s })} />
              {future && <ActionIcon action="delete" label="Xóa ca" destructive onClick={() => remove(s)} />}
            </div> : state === pending ? <ActionIcon key={s.id} action="check" showLabel label="Chấm công" onClick={() => setApproval([s])} /> : "Đã chốt",
          ];
        })} />
    </Panel>}

    {tab === 1 && <Panel title={`Xác nhận công tháng ${label}`}
      subtitle="Chỉ chấm ca đã kết thúc. Chọn nhiều ca để duyệt theo lịch hoặc chấm riêng để sửa giờ thực tế, ghi vắng."
      action={<button className="btn" disabled={!picked.length} onClick={() => setApproval(picked)}>Chốt ca đã chọn ({picked.length})</button>}>
      {!!waiting.length && <label className="tn-shift-all">
        <input type="checkbox" checked={picked.length === waiting.length}
          onChange={e => setSelected(e.target.checked ? waiting.map(s => s.id) : [])} />
        Chọn tất cả {waiting.length} ca chờ trong bộ lọc, gồm cả các trang sau
      </label>}
      <DataTable key={month + person + status} unit="ca" headers={["Chọn", "Nhân viên", "Ca theo lịch", "Trạng thái", "Giờ thực tế", "Nghỉ", "Thao tác"]}
        rows={ended.map(({ s, status: state }) => [
          state === pending ? <input key={s.id} aria-label={`Chọn ca ${s.id} của ${nameOf(s)}`} type="checkbox"
            checked={selected.includes(s.id)} onChange={e => setSelected(e.target.checked ? [...selected, s.id] : selected.filter(id => id !== s.id))} /> : "—",
          nameOf(s), <div key={s.id}>{showTime(s.start)}<br />{showTime(s.end)}</div>,
          <span className="tn-shift-state" data-state={state} key={s.id}>{state}</span>,
          s.actualStart ? <div key={s.id}>{showTime(s.actualStart)}<br />{showTime(s.actualEnd)}</div> : "—",
          s.actualStart ? `${s.breakMinutes ?? 0} phút` : "—",
          state === pending ? <ActionIcon key={s.id} action="check" showLabel label="Chấm công" onClick={() => setApproval([s])} /> :
            <div key={s.id}>{s.confirmedBy || "Đã chốt"}<small className="tn-shift-note">{showTime(s.confirmedAt)} {s.attendanceNote}</small></div>,
        ])} />
    </Panel>}

    {tab === 2 && <Panel title={`Bảng công tháng ${label}`} subtitle={`${branch} · Chỉ tính giờ thực làm đã duyệt sau khi trừ nghỉ. 8 giờ = 1 công.`}
      action={<button className="btn" disabled={!lines.length} onClick={download}><Download size={16} />Xuất Excel</button>}>
      {!!due && <Notice type="warning">Còn {due} ca đã kết thúc chưa chốt. Số công hiện tại là tạm tính.</Notice>}
      <DataTable key={month + person} unit="nhân viên"
        headers={["Nhân viên", "Ca bắt đầu", "Đã duyệt", "Vắng", "Chờ duyệt", "Ngày có làm", "Giờ thực làm", "Công quy đổi", "Chi tiết"]}
        rows={summary.map(r => [`${r.name} · ${r.id}`, r.scheduled, r.confirmed, r.absent, r.pending, r.dates, hours(r.paid), days(r.paid),
        <ActionIcon key={r.id} action="view" label="Chi tiết ca" onClick={() => setDetail(r.id)} />])} />
      <p className="tn-shift-hint">Ca bắt đầu, đã duyệt và vắng tính theo ngày bắt đầu ca. Ca qua tháng chia giờ thực làm và phút nghỉ theo tỷ lệ từng ngày. Nhiều ca cùng ngày chỉ tính một ngày có làm.</p>
    </Panel>}

    {plan && <PlanDialog edit={plan.edit} now={now} month={month} person={person} close={value => {
      setPlan(null);
      if (value) { go(value); setStatus(""); setPerson(""); }
    }} />}
    {!!approval.length && <AttendanceDialog shifts={approval} close={saved => { setApproval([]); if (saved) setSelected([]); }} />}
    {drill && <Modal title={`${drill.name} · ${label} · ${days(drill.paid)} công`} onClose={() => setDetail("")}>
      <DataTable unit="ca" headers={["Ca", "Theo lịch", "Thực tế", "Trạng thái", "Nghỉ trong tháng", "Thực làm trong tháng", "Ghi chú"]}
        rows={drill.rows.map(({ s, status, rest, paid }) => [s.id,
        <div key={s.id}>{showTime(s.start)}<br />{showTime(s.end)}</div>,
        s.actualStart ? <div key={s.id}>{showTime(s.actualStart)}<br />{showTime(s.actualEnd)}</div> : "—",
          status, `${rest} phút`, hours(paid), s.attendanceNote || "—"])} />
    </Modal>}
  </div>;
}
