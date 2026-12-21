import type { Settings } from "./types";

export type RentalMode = "self" | "driver";
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const VN_OFFSET = 7 * HOUR;

// datetime-local chứa giờ Việt Nam, kể cả khi khách ở múi giờ khác.
function toVN(ms: number) {
  return new Date(ms + VN_OFFSET).toISOString().slice(0, 16);
}

function timestamp(input: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(input)) return NaN;
  const ms = Date.parse(input + ":00+07:00");
  return Number.isFinite(ms) && toVN(ms) === input ? ms : NaN;
}

export function toInputDateTime(value: string) {
  const raw = value.trim();
  if (!raw) return "";
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(raw) && !/[zZ]$|[+-]\d{2}:\d{2}$/.test(raw)) {
    const local = raw.slice(0, 16);
    return Number.isFinite(timestamp(local)) ? local : "";
  }
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? toVN(ms) : "";
}

export function toLocalIso(value: string) {
  return value ? value + ":00" : "";
}

function openingHours(text: string) {
  if (text === "24/7" || /^00:00\s*[-–—]\s*24:00$/.test(text)) return [0, 1439];
  const m = /^([01]?\d|2[0-3]):([0-5]\d)\s*[-–—]\s*([01]?\d|2[0-3]):([0-5]\d)$/.exec(text);
  if (!m) return null;
  const open = Number(m[1]) * 60 + Number(m[2]);
  const close = Number(m[3]) * 60 + Number(m[4]);
  return open === close ? null : [open, close];
}

export function bookingWindow(
  settings: Settings, branchId: string, service: RentalMode,
  start: string, end: string, now = Date.now(),
) {
  const driver = service === "driver";
  const lead = driver ? settings.driverLeadHours ?? 4 : settings.selfLeadHours ?? 2;
  const minimum = settings.minRentalHours ?? 24;
  const hours = settings.branchHours?.[branchId]?.trim();
  const schedule = hours === undefined ? undefined : openingHours(hours);

  function nextOpen(ms: number) {
    const ceil = Math.ceil(ms / MINUTE) * MINUTE;
    if (!schedule) return ceil;
    const [open, close] = schedule;
    const minute = ((ceil + VN_OFFSET) / MINUTE % 1440 + 1440) % 1440;
    const inside = open < close ? minute >= open && minute <= close : minute >= open || minute <= close;
    return inside ? ceil : ceil + ((open - minute + 1440) % 1440) * MINUTE;
  }

  const s = timestamp(start), e = timestamp(end);
  const first = nextOpen(now + lead * HOUR);
  const minStart = toVN(first);
  const minEnd = toVN(nextOpen((Number.isFinite(s) ? Math.max(s, first) : first) + minimum * HOUR));
  const label = driver ? "Có tài xế" : "Tự lái";
  const hint = label + " · Đặt trước ít nhất " + lead + " giờ · Thuê tối thiểu " + minimum + " giờ"
    + (hours ? " · Nhận và trả xe " + hours : "") + " (giờ Việt Nam)";
  let error = "";
  if (schedule === null) error = "Giờ hoạt động chưa hợp lệ. Vui lòng liên hệ chi nhánh.";
  else if (!Number.isFinite(s) || !Number.isFinite(e)) error = "Nhập đủ ngày giờ nhận và trả xe.";
  else if (s < now + lead * HOUR) {
    const [date, time] = minStart.split("T");
    error = label + " cần đặt trước ít nhất " + lead + " giờ. Có thể nhận sớm nhất lúc "
      + time + " ngày " + date.split("-").reverse().join("/") + ".";
  } else if (e - s < minimum * HOUR) error = "Thời gian thuê tối thiểu là " + minimum + " giờ.";
  else if (nextOpen(s) !== s || nextOpen(e) !== e)
    error = "Vui lòng nhận và trả xe trong giờ hoạt động của chi nhánh (" + hours + ").";
  return { minStart, minEnd, error, hint };
}
