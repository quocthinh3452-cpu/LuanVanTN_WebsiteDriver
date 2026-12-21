"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import type { Shift } from "@/lib/types";
import { days, hours, localMinute, monthLines, showTime, summarize } from "@/lib/shiftAttendance";
import { DataTable, Notice, Panel } from "../shared/UI";
import { useStore } from "../shared/Store";
import { StaffSchedule } from "./Schedule";

type Item = Pick<Shift,"attendance"|"actualStart"|"actualEnd"|"breakMinutes"> & {
  id: number; branchId: number; startAt: string; endAt: string;
};

export function ScheduleAndTimecard() {
  const [show,setShow] = useState(false);
  const [now,setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const timer = window.setInterval(tick,30000);
    window.addEventListener("focus",tick);
    return () => { window.clearInterval(timer); window.removeEventListener("focus",tick); };
  },[]);
  const current = localMinute(now).slice(0,7);
  return <>
    <div className="panel compact-toolbar">
      <p>{show ? "Xem số giờ và ngày công cá nhân theo tháng." : "Các ca đã kết thúc từ tháng trước nằm trong bảng công cá nhân."}</p>
      <button type="button" className="btn btn-secondary" onClick={() => setShow(v => !v)}>
        {show ? "Về lịch làm việc" : "Bảng công của tôi"}
      </button>
    </div>
    {show ? <Timecard current={current} now={now}/> : <StaffSchedule key={current}/>}
  </>;
}

function Timecard({current,now}:{current:string;now:number}) {
  const { session, authHeader } = useStore();
  const [selected,setSelected] = useState("");
  const month = selected || current;
  const staff = session?.role === "staff" ? session.personId : "";
  const branch = session?.branchId;
  const key = staff + "/" + branch + "/" + month;
  const [result,setResult] = useState<{key:string; shifts:Shift[]; error?:string}>();
  useEffect(() => {
    if (!authHeader || !staff || !branch) return;
    const abort = new AbortController();
    apiFetch<Item[]>("/api/staff/schedule?month=" + encodeURIComponent(month), {authHeader,signal:abort.signal})
      .then(rows => {
        if (abort.signal.aborted) return;
        const shifts = rows.filter(r => "b"+r.branchId === branch).map(r => ({
          ...r, id:"sh"+r.id, branchId:branch, personId:staff, start:r.startAt, end:r.endAt,
        }));
        setResult({key,shifts});
      })
      .catch(() => {
        if (!abort.signal.aborted) setResult({key,shifts:[],error:"Chưa tải được bảng công. Hệ thống sẽ thử lại."});
      });
    return () => abort.abort();
  },[authHeader,staff,branch,key,month,now]);
  const lines = monthLines(result?.key === key ? result.shifts : [],month,now);
  const total = summarize(lines)[0];
  return <Panel title="Bảng công của tôi" subtitle="Số giờ thực làm sau khi trừ nghỉ. Chỉ tính các ca đã được quản lý xác nhận."
    action={<label className="field">Tháng công<input type="month" min="1000-01" max="9998-12" value={month}
      onChange={e => {
        const value = e.target.value;
        if (!value || value === current) setSelected("");
        else if (value >= "1000-01" && value <= "9998-12" && value.length === 7) setSelected(value);
      }}/></label>}>
    {result?.key !== key ? <p>Đang tải bảng công…</p> : result.error ? <Notice type="error">{result.error}</Notice> : <>
      {total && <Notice>{total.dates} ngày có làm · {hours(total.paid)} · {days(total.paid)} công quy đổi · {total.pending} ca chờ xác nhận · {total.absent} ca vắng</Notice>}
      <DataTable key={month} unit="ca" headers={["Bắt đầu","Kết thúc","Trạng thái","Vào thực tế","Ra thực tế","Nghỉ trong tháng","Thực làm trong tháng"]}
        rows={lines.map(({s,status,rest,paid}) => [
          showTime(s.start),showTime(s.end),status,showTime(s.actualStart),showTime(s.actualEnd),
          s.actualStart ? `${rest} phút` : "—",s.actualStart ? hours(paid) : "—",
        ])}/>
    </>}
  </Panel>;
}
