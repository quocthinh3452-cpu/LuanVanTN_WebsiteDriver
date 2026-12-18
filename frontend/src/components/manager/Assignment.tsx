"use client";
import { useState, type FormEvent } from "react";
import type { Task } from "@/lib/types";
import { useScope, str, opt } from "../shared/helpers";
import { Panel, Select, Notice, DataTable, FormActions, FormPopup } from "../shared/UI";
import { makeId, overlaps } from "@/lib/rules";

export function ManagerAssignment() {
  const { db, branchId, bookings, mutate, toast, command } = useScope("manager");
  const [open, setOpen] = useState(false);

  const orders = bookings.filter((b) => b.status === "kyc-approved");
  const [selected, setSelected] = useState(""),
    [handover, setHandover] = useState("");
  const chosen = orders.find((x) => x.id === selected) || orders[0];
  const staff = db.people.filter((p) => p.role === "staff" && p.branchId === branchId && p.active);
  const [adding,setAdding]=useState(false);
  const candidates=staff.filter(x=>!x.licenseClass?.trim());
  const pickupId=handover||chosen?.assignedStaffId||staff[0]?.id;
  const seats=db.vehicles.find(x=>x.id===chosen?.vehicleId)?.seats??0;
  const drivers=staff.filter(x=>x.id!==pickupId && (seats>9?["D","D1","D2","E"]:
      ["B","B1","B2","C","C1","D","D1","D2","E"]).includes(x.licenseClass?.trim().toUpperCase()||""));
  const tasks = db.tasks.filter(
    (t) =>
      t.branchId === branchId &&
      bookings.some((b) => b.id === t.bookingId && ["kyc-approved", "rented"].includes(b.status)),
  );

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(e.currentTarget),
      bookingId = str(f, "booking"),
      staffId = str(f, "staff"),
      driverId = str(f, "driver");
    const b = db.bookings.find((x) => x.id === bookingId),
      person = db.people.find((p) => p.id === staffId);
    if (!b || b.status !== "kyc-approved" || !person) {
      toast("Đơn hoặc nhân sự chưa hợp lệ.", "bad");
      return;
    }
    const at = new Date(b.start).getTime();
    function onShift(id: string) {
      const end=Date.parse(b!.end);
      const shifts=db.shifts.filter(s=>s.personId===id&&s.branchId===branchId);
      return shifts.some(s=>Date.parse(s.start)<=at&&at<Date.parse(s.end))
        && (id===staffId||shifts.some(s=>Date.parse(s.start)<end&&end<=Date.parse(s.end)));
    }
    if (!onShift(staffId)) {
      toast("Nhân viên chưa có ca trực tại thời điểm giao xe.", "bad");
      return;
    }
    const conflicting = (id: string) =>
      db.tasks.some(
        (t) =>
          t.bookingId !== b.id &&
          (t.staffId === id || t.driverId === id) &&
          (() => {
            const x = db.bookings.find((b) => b.id === t.bookingId);
            return !!x && ["kyc-approved", "rented"].includes(x.status) && overlaps(b.start, b.end, x.start, x.end);
          })(),
      );
    if (conflicting(staffId)) {
      toast("Nhân viên đang được phân công đơn trùng lịch.", "bad");
      return;
    }
    if (b.service === "driver") {
      const d = db.people.find((p) => p.id === driverId && p.active);
      if (driverId === staffId) {
        toast("Tài xế và nhân viên giao nhận phải khác nhau.", "bad");
        return;
      }
      if (!d || !drivers.some(x=>x.id===driverId) || !onShift(driverId)) {
        toast("Tài xế phải có ca lúc nhận và lúc trả xe. Có thể dùng hai ca khác nhau.", "bad");
        return;
      }
      if (conflicting(driverId)) {
        toast("Tài xế đang thực hiện chuyến khác.", "bad");
        return;
      }
    }
    const task: Task = {
      id: makeId("TASK"),
      bookingId: b.id,
      staffId,
      driverId: b.service === "driver" ? driverId : undefined,
      branchId,
      status: "assigned",
    };
    if (
      !(await mutate((d) => ({
        ...d,
        tasks: [...d.tasks.filter((t) => t.bookingId !== b.id), task],
        bookings: d.bookings.map((x) =>
          x.id === b.id ? { ...x, assignedStaffId: staffId, assignedDriverId: task.driverId } : x,
        ),
      })))
    )
      return;
    toast("Phân công thành công.");
    form.reset();
    setOpen(false);
  }

  return (
    <Panel
      title={`Danh sách điều phối (${tasks.length})`}
      subtitle="Chỉ phân công các đơn đã duyệt KYC và nhân sự đúng ca."
      action={
        <FormPopup
          inline
          open={open}
          onOpenChange={(v) => {
            setOpen(v);
            setHandover("");
            setSelected("");
          }}
          title="Phân công nhiệm vụ / tài xế"
          trigger="Phân công mới"
          disabled={!orders.length}
        >
          <form
            key={chosen?.id}
            onChange={(e) => {
              const x = e.target;
              if (x instanceof HTMLSelectElement) {
                if (x.name === "booking") {
                  setSelected(x.value);
                  setHandover("");
                }
                if (x.name === "staff") setHandover(x.value);
              }
            }}
            onSubmit={submit}
            className="form-grid"
          >
            <Select
              name="booking"
              defaultValue={chosen?.id}
              label="Đơn cần phân công"
              options={orders.map((b) => ({
                value: b.id,
                label:
                  b.id +
                  (b.service === "driver" ? " · Có tài xế · " : " · Tự lái · ") +
                  b.name +
                  " · " +
                  db.vehicles.find((v) => v.id === b.vehicleId)?.name,
              }))}
            />
            {chosen && (
              <Notice>
                {new Date(chosen.start).toLocaleString("vi-VN")} → {new Date(chosen.end).toLocaleString("vi-VN")}
              </Notice>
            )}
            <Select
              defaultValue={chosen?.assignedStaffId}
              name="staff"
              label="Nhân viên giao/nhận xe"
              options={opt(staff)}
              required
            />
            {chosen?.service === "driver" && (
              <>
                <Select key={pickupId} required name="driver" label="Tài xế"
                  defaultValue={drivers.some(d=>d.id===chosen.assignedDriverId)?chosen.assignedDriverId:""}
                  options={[{value:"",label:"Chọn tài xế"},...drivers.map(d=>({value:d.id,label:d.name+" · "+d.licenseClass}))]}/>
                <Notice>{drivers.length?"Cần ca lúc nhận và trả xe. Tài xế được giữ lịch cả chuyến.":
                "Chưa có tài xế khác đủ hạng GPLX. Đổi người giao xe hoặc thêm tài xế."}</Notice>
                <button type="button" className="btn btn-secondary" onClick={()=>{setOpen(false);setAdding(true)}}>
                  Thêm tài xế
                </button>
              </>
            )}
            <FormActions label="Xác nhận phân công" />
          </form>
          <Notice type="warning">Kiểm tra nhân sự trong ca, không trùng chuyến và tài xế có GPLX phù hợp.</Notice>
        </FormPopup>
      }
    >
      <FormPopup inline open={adding} onOpenChange={setAdding} trigger="Thêm tài xế" title="Thêm tài xế tại chi nhánh">
        {!candidates.length?<Notice>Không còn nhân viên chưa có GPLX. Nhờ admin tạo tài khoản nhân viên thuộc chi nhánh này nếu cần thêm người.</Notice>:
        <form className="form-grid" onSubmit={async e=>{
          e.preventDefault();
          const f=new FormData(e.currentTarget);
          if(await command?.("driver-add",{personId:str(f,"personId"),grade:str(f,"grade"),verified:f.has("verified")})){
            setAdding(false);toast("Đã thêm tài xế. Hãy kiểm tra ca nhận và trả xe.");
          }
        }}>
          <Select required name="personId" label="Nhân viên" options={opt(candidates)}/>
          <Select required name="grade" label="Hạng GPLX" options={["","B","B1","B2","C","C1","D","D1","D2","E"].map(value=>({value,label:value||"Chọn hạng"}))}/>
          <label><input type="checkbox" name="verified" required/> Đã đối chiếu GPLX và thời hạn.</label>
          <FormActions label="Thêm tài xế"/>
        </form>}
      </FormPopup>
      <DataTable
        unit="nhiệm vụ"
        headers={["Đơn", "Khách hàng", "Xe", "Nhân viên giao/nhận", "Tài xế"]}
        rows={tasks.map((t) => {
          const bk = db.bookings.find((b) => b.id === t.bookingId);
          const car = db.vehicles.find((v) => v.id === bk?.vehicleId);
          return [
            <b key={t.id}>#{t.bookingId}</b>,
            bk?.name || "—",
            car ? `${car.name} (${car.plate})` : "—",
            db.people.find((p) => p.id === t.staffId)?.name || "—",
            db.people.find((p) => p.id === t.driverId)?.name || "Không có",
          ];
        })}
      />
    </Panel>
  );
}
