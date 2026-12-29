import type { Banner, Branch } from "@/lib/types";

export type Trip = {
  id: number;
  branchId: number;
  vehicleName: string;
  status: string;
  startAt: string;
  endAt: string;
  expiresAt?: string;
  kycStatus?: string;
  paymentReview?: boolean;
};

export type CustomerNotice = {
  id: string;
  title: string;
  body: string;
  href: string;
  icon: "car" | "time" | "kyc" | "news";
  priority: number;
};

const clock = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit",
  day: "2-digit", month: "2-digit", year: "numeric", hourCycle: "h23",
});

function millis(raw?: string) {
  if (!raw) return NaN;
  const iso = raw.replace(" ", "T");
  return Date.parse(/(Z|[+-]\d\d:?\d\d)$/i.test(iso) ? iso : iso + "+07:00");
}

export function customerNotices(trips: Trip[], kyc: string | undefined, branches: Branch[], banner: Banner, now: number) {
  const result: CustomerNotice[] = [];
  const profile = "/customer/ho-so-kyc";
  const statuses: Record<string, string> = {
    cho_duyet: "Hồ sơ KYC đang chờ duyệt",
    da_duyet: "Hồ sơ KYC đã được duyệt",
    tu_choi: "Hồ sơ KYC cần bổ sung",
  };
  if (kyc && statuses[kyc]) result.push({
    id: "kyc-" + kyc, title: statuses[kyc], icon: "kyc", href: profile,
    body: kyc === "tu_choi" ? "Xem lý do và gửi lại hồ sơ trước khi nhận xe." : "Xem thông tin xác minh của bạn.",
    priority: kyc === "tu_choi" ? 1 : 5,
  });

  let recentClosed = 0;
  for (const trip of trips) {
    const { id, status } = trip;
    const car = (trip.vehicleName || "Xe thuê") + " · Đơn #" + id;
    const location = branches.find((b) => b.id === "b" + trip.branchId)?.name;
    const href = "/customer/don-thue?notice=" + encodeURIComponent(id);
    if (trip.paymentReview) result.push({
      id: "review-" + id, title: "Cần đối soát VNPay · Đơn #" + id,
      body: "Khoản tiền chưa được áp dụng. Không thanh toán lại. Mở đơn để xem hướng dẫn.",
      href, priority: 0, icon: "news",
    });
    const key = id + "-" + status;
    if (status === "cho_coc") {
      const until = millis(trip.expiresAt);
      if (until > now) result.push({
        id: key + until, title: "Chờ thanh toán cọc", icon: "time", priority: 0, href,
        body: car + ". Giữ chỗ đến " + clock.format(until) + ".",
      });
      continue;
    }
    if (status === "da_huy" || status === "hoan_thanh") {
      if (recentClosed++ < 5) result.push({
        id: key, title: status === "da_huy" ? "Đơn thuê đã hủy" : "Chuyến đi đã hoàn thành",
        icon: "car", href, body: car, priority: 8,
      });
      continue;
    }
    const returning = status === "dang_thue";
    if (!returning && status !== "da_coc" && status !== "da_xac_nhan") continue;
    const at = millis(returning ? trip.endAt : trip.startAt);
    if (!Number.isFinite(at)) continue;
    const hours = (at - now) / 3600000;
    const stage = hours <= 0 ? 0 : hours <= 2 ? 2 : hours <= 24 ? 24 : 48;
    const action = returning ? "trả xe" : "nhận xe";
    const title = stage === 0 ? "Đã đến giờ " + action
      : stage === 2 ? "Sắp đến giờ " + action
      : stage === 24 ? "Nhắc lịch " + action + " trong 24 giờ tới"
      : returning ? "Bạn đang thuê xe" : status === "da_coc" ? "Đã nhận tiền cọc" : "Đã xác nhận lịch nhận xe";
    if (status === "da_coc" && kyc !== "cho_duyet") {
      const task = kyc === "tu_choi" ? "Bổ sung hồ sơ KYC"
        : kyc === "da_duyet" ? "Kiểm tra hiệu lực GPLX" : "Hoàn tất KYC";
      result.push({
        id: [key, "kyc", kyc || "missing", at, stage].join("-"),
        title: task + " · Đơn #" + id,
        icon: "kyc", href: profile, priority: stage <= 2 ? 0 : stage <= 24 ? 1 : 2,
        body: car + " · Nhận xe lúc " + clock.format(at) + ". "
          + (kyc === "da_duyet" ? "Kiểm tra hạn GPLX đến ngày trả và liên hệ chi nhánh để xác nhận đơn."
            : "Gửi CCCD và GPLX để được duyệt trước khi giao xe. Nếu đã đến bãi, hãy nhờ nhân viên hỗ trợ."),
      });
    }
    result.push({
      id: [key, at, stage, trip.branchId].join("-"), title, icon: stage < 48 ? "time" : "car",
      priority: stage === 0 ? 0 : stage === 2 ? 1 : stage === 24 ? 2 : 4,
      href, body: car + " · " + (returning ? "Trả" : "Nhận") + " lúc " + clock.format(at)
        + (location ? " tại " + location : "") + ".",
    });
  }
  if (banner?.enabled && banner.heading?.trim()) {
    const content = banner.heading + "|" + banner.subtitle;
    let version = 0;
    for (const char of content) version = (version * 31 + char.charCodeAt(0)) | 0;
    result.push({ id: "news-" + version, icon: "news", title: banner.heading,
      body: banner.subtitle || "Xem thông tin mới trên trang chủ.", href: "/", priority: 6 });
  }
  result.push({ id: "welcome", icon: "news", title: "Chào mừng bạn đến với TN DRIVE",
    body: "Tìm xe theo chi nhánh và thời gian bạn muốn nhận, trả xe.", href: "/customer/tim-xe", priority: 9 });
  return result.sort((a, b) => a.priority - b.priority);
}
