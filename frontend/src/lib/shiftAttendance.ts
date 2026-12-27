import type { Shift } from "./types";
//file này chứa các hàm tiện ích liên quan đến việc quản lý ca trực và chấm công trong hệ thống.
// MySQL DATETIME là giờ Việt Nam. Chuỗi có Z hoặc múi giờ đã là một thời điểm tuyệt đối.
const MINUTE = 60_000;
const DAY = 1440 * MINUTE;
const VN = 7 * 60 * MINUTE;
export const stamp = (text: string) =>
  Date.parse(/[zZ]|[+-]\d\d:\d\d$/.test(text) ? text : text + "+07:00");
export const localMinute = (ms: number) => new Date(ms + VN).toISOString().slice(0, 16);
export function showTime(value?: string) {
  if (!value) return "—";
  const v = localMinute(stamp(value));
  return `${v.slice(11)} · ${v.slice(8, 10)}/${v.slice(5, 7)}/${v.slice(0, 4)}`;
}
export const hours = (minutes: number) => `${Math.floor(minutes / 60)} giờ ${String(minutes % 60).padStart(2, "0")} phút`;
export const days = (minutes: number) =>
  (minutes / 480).toLocaleString("vi-VN", { maximumFractionDigits: 3 });

export function monthBounds(month: string) {
  const first = stamp(month + "-01T00:00");
  const next = stamp(localMinute(first + 32 * DAY).slice(0, 7) + "-01T00:00");
  return { first, next };
}

export function phase(s: Shift, now: number) {
  if (s.attendance === "vang") return "Vắng";
  if (s.attendance === "da_xac_nhan") return "Đã xác nhận";
  if (stamp(s.end) <= now) return "Chờ xác nhận";
  return stamp(s.start) > now ? "Sắp tới" : "Đang trực";
}

export function conflicts(all: Shift[], people: string[], start: string, end: string, editing?: string) {
  return people.filter(id => all.some(s => s.id !== editing && s.personId === id &&
    stamp(s.start) < stamp(end) && stamp(s.end) > stamp(start)));
}

export function defaults(now: number, month: string) {
  const today = localMinute(now).slice(0, 10);
  const day = month > today.slice(0, 7) ? month + "-01" : today;
  const rounded = Math.ceil(now / (15 * MINUTE)) * 15 * MINUTE;
  const start = Math.max(stamp(day + "T08:00"), Math.min(rounded, stamp(day + "T23:59")));
  const end = start === stamp(day + "T08:00") ? stamp(day + "T17:00") : start + 8 * 60 * MINUTE;
  return { start: localMinute(start), end: localMinute(end) };
}

function sliceShift(s: Shift, first: number, next: number, now: number) {
  const start = stamp(s.start), end = stamp(s.end);
  const planned = Math.max(0, Math.round((Math.min(end, next) - Math.max(start, first)) / MINUTE));
  const begins = start >= first && start < next;
  const dates: string[] = [];
  let paid = 0, rest = 0;
  if (s.attendance === "da_xac_nhan" && s.actualStart && s.actualEnd) {
    const a = stamp(s.actualStart), b = stamp(s.actualEnd);
    const pause = s.breakMinutes ?? 0;
    // Không có mốc nghỉ cụ thể. Chia phút nghỉ theo tỷ lệ thời gian, làm tròn lũy kế
    // để tổng phút hai tháng bằng chính xác tổng của ca qua đêm.
    const pauseAt = (t: number) => Math.round(pause * (t - a) / (b - a));
    for (let t = Math.max(a, first); t < Math.min(b, next);) {
      const day = localMinute(t).slice(0, 10);
      const until = Math.min(b, next, stamp(day + "T00:00") + DAY);
      const deduction = pauseAt(until) - pauseAt(t);
      const minutes = Math.round((until - t) / MINUTE) - deduction;
      if (minutes > 0) dates.push(day);
      paid += minutes;
      rest += deduction;
      t = until;
    }
  }
  return { s, status: phase(s, now), begins, planned, paid, rest, dates };
}

export type MonthLine = ReturnType<typeof sliceShift>;
export function monthLines(shifts: Shift[], month: string, now: number) {
  const { first, next } = monthBounds(month);
  return shifts.filter(s => (stamp(s.start) < next && stamp(s.end) > first) ||
    (s.attendance === "da_xac_nhan" && s.actualStart && s.actualEnd &&
      stamp(s.actualStart) < next && stamp(s.actualEnd) > first))
    .sort((a, b) => stamp(a.start) - stamp(b.start) || a.personId.localeCompare(b.personId))
    .map(s => sliceShift(s, first, next, now));
}

export function summarize(lines: MonthLine[]) {
  const grouped = new Map<string, MonthLine[]>();
  for (const row of lines) {
    const key = row.s.personId;
    const group = grouped.get(key) ?? [];
    group.push(row);
    grouped.set(key, group);
  }
  return Array.from(grouped, ([id, rows]) => ({
    id, name: rows[0].s.personName || id, rows,
    scheduled: rows.filter(r => r.begins).length,
    confirmed: rows.filter(r => r.begins && r.status === "Đã xác nhận").length,
    absent: rows.filter(r => r.begins && r.status === "Vắng").length,
    pending: rows.filter(r => r.status === "Chờ xác nhận").length,
    planned: rows.reduce((sum, r) => sum + r.planned, 0),
    paid: rows.reduce((sum, r) => sum + r.paid, 0),
    dates: new Set(rows.flatMap(r => r.dates)).size,
  })).sort((a, b) => a.name.localeCompare(b.name, "vi"));
}
