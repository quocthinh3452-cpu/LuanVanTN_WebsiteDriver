"use client";
//file này chứa các thành phần giao diện người dùng cho vai trò quản lý chi nhánh trong hệ thống.
// Nó định nghĩa các màn hình khác nhau mà quản lý có thể truy cập, bao gồm tổng quan chi nhánh, quản lý nhân viên, 
// phân công nhiệm vụ, thông tin chi nhánh, quản lý xe, lịch bảo dưỡng, hợp đồng và hóa đơn, doanh thu, voucher,
import { useState, type FormEvent } from "react";
import type { Shift } from "@/lib/types";
import { conflicts, defaults, hours, localMinute, phase, showTime, stamp } from "@/lib/shiftAttendance";
import { askConfirm } from "../shared/dialog";
import { useScope, str } from "../shared/helpers";
import { Field, FormActions, Modal, Notice } from "../shared/UI";

export const previous = (s: Shift) => ({
  id: s.id, oldPersonId: s.personId, oldStart: s.start, oldEnd: s.end,
});

export function PlanDialog({ edit, now, month, person, close }: {
  edit?: Shift; now: number; month: string; person: string; close: (month?: string) => void;
}) {
  const { db, branchId, command, toast } = useScope("manager");
  const staff = db.people.filter(p => p.branchId === branchId && p.active && p.role === "staff");
  const live = edit && phase(edit,now) === "Đang trực";
  const [initial] = useState(() => defaults(now,month));
  const [start,setStart] = useState(edit ? localMinute(stamp(edit.start)) : initial.start);
  const [end,setEnd] = useState(edit ? localMinute(stamp(edit.end)) : initial.end);
  const [saving,setSaving] = useState(false);
  const late = !live && !!start && start < localMinute(now);
  const busy = conflicts(db.shifts,staff.map(p => p.id),start,end,edit?.id);
  const [selected,select] = useState<string[]>(edit ? [edit.personId] :
    staff.some(p => p.id === person) ? [person] : []);
  const blocked = staff.filter(p => selected.includes(p.id) && busy.includes(p.id));

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving || !command) return;
    const f = new FormData(e.currentTarget);
    const at = Date.now();
    if (!selected.length || blocked.length) return toast("Kiểm tra nhân viên được chọn.", "bad");
    if ((!live && start.slice(0,10) < localMinute(at).slice(0,10)) || stamp(end) <= at ||
        stamp(end) <= stamp(start) || stamp(end) - stamp(start) > 16 * 3600000)
      return toast("Ca phải còn hiệu lực, giờ kết thúc sau giờ bắt đầu và tối đa 16 giờ.", "bad");
    const reason = str(f,"reason");
    const acknowledged = !live && start < localMinute(at);
    if (acknowledged && !reason) return toast("Ghi lý do xếp bổ sung cho ca đang diễn ra.", "bad");
    setSaving(true);
    try {
      if (acknowledged && !await askConfirm(`Ca bắt đầu lúc ${showTime(start)}. Xác nhận xếp bổ sung cho ${selected.length} nhân viên?`)) return;
      const payload = { branchId, start, end, reason, acknowledged };
      const ok = edit
        ? await command("shift-update",{ ...previous(edit), ...payload, personId:selected[0] })
        : await command("shift-create",{ ...payload, personIds:selected });
      if (ok) {
        toast(edit ? "Đã cập nhật ca trực." : `Đã phân cùng ca cho ${selected.length} nhân viên.`);
        close(start.slice(0,7));
      }
    } finally { setSaving(false); }
  }

  return <Modal title={edit ? "Sửa ca trực" : "Phân ca nhân viên"} onClose={() => !saving && close()}>
    <form onSubmit={submit} className="form-grid">
      <label className="field">Bắt đầu ca
        <input type="datetime-local" required value={start} readOnly={!!live}
          min={live ? undefined : localMinute(now).slice(0,10) + "T00:00"}
          onChange={e => setStart(e.target.value)} />
      </label>
      <label className="field">Kết thúc ca
        <input type="datetime-local" required value={end} onChange={e => setEnd(e.target.value)} />
      </label>
      {live ? <div className="notice-container"><Notice>{edit?.personName} đang trực. Chỉ được điều chỉnh giờ kết thúc.</Notice></div> :
        <fieldset className="tn-shift-people">
          <legend>{edit ? "Nhân viên phụ trách" : `Chọn một hoặc nhiều nhân viên · Đã chọn ${selected.length}`}</legend>
          {!staff.length && <p>Chi nhánh chưa có nhân viên đang hoạt động.</p>}
          {staff.map(p => {
            const chosen = selected.includes(p.id);
            const overlap = busy.includes(p.id);
            return <label key={p.id} className={overlap ? "tn-shift-busy" : ""}>
              <input type={edit ? "radio" : "checkbox"} name="person" value={p.id}
                disabled={overlap && !chosen} checked={chosen}
                onChange={e => select(edit ? [p.id] : e.target.checked
                  ? [...selected,p.id] : selected.filter(id => id !== p.id))} />
              {p.name} · {p.id}{overlap && " (trùng ca)"}
            </label>;
          })}
        </fieldset>}
      {!!blocked.length && <div className="notice-container"><Notice type="warning">
        {blocked.map(p => p.name).join(", ")} trùng lịch. Hãy bỏ chọn hoặc đổi giờ trước khi lưu.
      </Notice></div>}
      {late && <div className="notice-container">
        <Field label="Lý do xếp bổ sung ca đã bắt đầu hôm nay" name="reason" maxLength={230} required />
      </div>}
      <p className="tn-shift-hint">Giờ Việt Nam · Tối đa 16 giờ. Chọn ngày kết thúc kế tiếp nếu trực qua đêm.</p>
      <FormActions disabled={!command || saving || !selected.length || !!blocked.length}
        label={edit ? "Lưu ca trực" : `Phân ca cho ${selected.length} người`} />
    </form>
  </Modal>;
}

export function AttendanceDialog({ shifts, close }: { shifts: Shift[]; close: (saved?: boolean) => void }) {
  const { command, toast, bookings } = useScope("manager");
  const one = shifts[0], many = shifts.length > 1;
  const [absent,setAbsent] = useState(false);
  const [saving,setSaving] = useState(false);
  const [start,setStart] = useState(localMinute(stamp(one.start)));
  const [end,setEnd] = useState(localMinute(stamp(one.end)));
  const [rest,setRest] = useState("0");
  const pause = absent ? 0 : Number(rest);
  const intervals = shifts.map(s => many ? [stamp(s.start),stamp(s.end)] : [stamp(start),stamp(end)]);
  const minutes = intervals.map(([a,b]) => (b - a) / 60000 - pause);
  const total = absent ? 0 : minutes.reduce((a,b) => a+b,0);
  const overtime = stamp(start) < stamp(one.start) || stamp(end) > stamp(one.end);

  // Biên bản giao và nhận có thể do hai người khác nhau ký.
  const events = bookings.flatMap((b) => [
    { person: b.checkin?.staffId, time: b.checkin?.at, label: "Giao xe" },
    { person: b.checkoutStaffId, time: b.checkout?.at, label: "Nhận xe" },
  ].flatMap(({ person, time, label }) => {
    if (!person || !time) return [];
    const at = stamp(time);
    const shift = shifts.find(s => s.branchId === b.branchId && s.personId === person &&
      stamp(s.start) <= at && at < stamp(s.end));
    return shift ? [{ at, shift, label, order: b.id.replace(/^o/, ""), time }] : [];
  })).sort((a, b) => a.at - b.at);
  const conflict = !many && events.find(({ at }) => absent || at < stamp(start) || at >= stamp(end));

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving || !command || conflict) return;
    const note = str(new FormData(e.currentTarget),"attendanceNote");
    if (!absent && (minutes.some(v => !(v > 0)) || !Number.isInteger(pause) || pause < 0 ||
      intervals.some(([a,b]) => b > Date.now() || b-a > 16 * 3600000)))
      return toast("Kiểm tra giờ vào, giờ ra và số phút nghỉ của từng ca. Thời gian làm phải lớn hơn 0.", "bad");
    if ((absent || (!many && overtime)) && !note) return toast("Vui lòng nhập lý do.", "bad");
    setSaving(true);
    try {
      const message = absent ? `Ghi vắng cho ${one.personName}` :
        `Chốt ${shifts.length} ca với tổng ${hours(total)}, trừ ${pause} phút nghỉ mỗi ca`;
      if (!await askConfirm(message + "? Sau khi chốt không thể sửa hoặc xác nhận lại.")) return;
      const payload = { attendance: absent ? "vang" : "da_xac_nhan", attendanceNote:note, breakMinutes:pause };
      const ok = many
        ? await command("shift-confirm-many",{...payload,ids:shifts.map(s => s.id)})
        : await command("shift-confirm",{...payload,id:one.id,actualStart:start,actualEnd:end});
      if (ok) {
        toast(absent ? "Đã ghi nhận vắng." : `Đã chốt công ${shifts.length} ca.`);
        close(true);
      }
    } finally { setSaving(false); }
  }

  return <Modal title={many ? "Xác nhận theo giờ đã phân" : "Xác nhận công"} onClose={() => !saving && close()}>
    <form className="form-grid" onSubmit={submit}>
      <div className="tn-shift-summary">
        {shifts.map(s => <p key={s.id}><strong>{s.personName} · {s.personId}</strong> · {showTime(s.start)} → {showTime(s.end)}</p>)}
      </div>
      {events.length > 0 && (
        <div style={{ gridColumn: "1 / -1" }}>
          <strong>Biên bản giao nhận đã xác nhận ({events.length})</strong>
          <div style={{ maxHeight: 150, overflowY: "auto", margin: "8px 0" }}>
            {events.map(({ shift, label, order, time }) => (
              <p key={label + order}>
                {many && (shift.personName + " · ")}{label} đơn #{order} · {showTime(time)}
              </p>
            ))}
          </div>
          {!many && <Notice type={conflict ? "error" : "warning"}>
            {conflict && ("Kiểm tra lại đơn #" + conflict.order + ". ")}
            Ca có biên bản nên không thể ghi vắng. Giờ vào phải trước hoặc bằng lần giao nhận đầu tiên,
            giờ ra phải sau lần cuối cùng.
          </Notice>}
        </div>
      )}
      {!many && <label className="field">Kết quả ca
        <select value={absent ? "absent" : "worked"} onChange={e => setAbsent(e.target.value === "absent")}>
          <option value="worked">Có làm</option><option value="absent" disabled={events.length > 0}>Vắng cả ca</option>
        </select>
      </label>}
      {!absent && <>
        <label className="field">{many ? "Phút nghỉ mỗi ca" : "Phút nghỉ không tính công"}
          <input type="number" min={0} max={959} value={rest} onChange={e => setRest(e.target.value)} required />
        </label>
        {!many && <>
          <label className="field">Vào thực tế<input type="datetime-local" required value={start} onChange={e => setStart(e.target.value)} /></label>
          <label className="field">Ra thực tế<input type="datetime-local" required value={end} onChange={e => setEnd(e.target.value)} /></label>
        </>}
      </>}
      <div className="notice-container">
        <Field name="attendanceNote" label={absent ? "Lý do vắng" : overtime && !many ? "Lý do làm ngoài giờ" : "Ghi chú công"}
          maxLength={255} required={absent || (!many && overtime)} />
        <Notice>{many && "Dùng giờ đã phân cho tất cả ca được chọn. "}
          {Number.isFinite(total) && total >= 0 ? `Tổng thực làm cả ca · ${hours(total)}` : "Kiểm tra giờ làm và phút nghỉ."}
        </Notice>
      </div>
      <FormActions disabled={!command || saving || !!conflict} label={absent ? "Ghi vắng" : `Chốt công ${shifts.length} ca`} />
    </form>
  </Modal>;
}
