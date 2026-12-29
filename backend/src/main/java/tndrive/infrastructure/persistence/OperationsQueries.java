package tndrive.infrastructure.persistence;

import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import com.fasterxml.jackson.databind.ObjectMapper;
import tndrive.domain.Operator;

final class OperationsQueries extends SqlSupport {
    OperationsQueries(JdbcTemplate db, ObjectMapper json) {
        super(db, json);
    }

    private List< Map<String, Object> > scoped(Operator a, String sql, String column) {
        return a.admin() ? rows(sql) : rows(sql + " AND " + column + "=?", a.branch());
    }

    Map<String, Object> snapshot(Operator a) {
        var branches = scoped(a, "SELECT * FROM chi_nhanh WHERE 1=1", "ma_chi_nhanh").stream()
                .map(r -> map(
                        "id", key("b", r.get("ma_chi_nhanh")),
                        "name", r.get("ten_chi_nhanh"),
                        "address", r.get("dia_chi"),
                        "phone", r.get("so_dien_thoai"),
                        "mapsUrl", s(r, "lien_ket_google_maps"),
                        "hours", r.get("gio_hoat_dong"),
                        "managerId", key("u", db.queryForObject(
                                "SELECT MIN(n.ma_tai_khoan) FROM nhan_su_chi_nhanh n JOIN tai_khoan t USING(ma_tai_khoan) WHERE n.ma_chi_nhanh=? AND n.dang_lam_viec=1 AND t.vai_tro='quan_ly'",
                                Long.class, r.get("ma_chi_nhanh"))),
                        "active", "hoat_dong".equals(r.get("trang_thai"))
                )).toList();

        var vehicles = scoped(a,
                "SELECT x.*,h.ten_hang_xe,l.ten_loai_xe FROM xe x JOIN hang_xe h USING(ma_hang_xe) JOIN loai_xe l USING(ma_loai_xe) WHERE 1=1",
                "x.ma_chi_nhanh").stream()
                .map(r -> map(
                        "id", key("v", r.get("ma_xe")),
                        "plate", r.get("bien_so"),
                        "name", r.get("dong_xe"),
                        "brand", r.get("ten_hang_xe"),
                        "category", r.get("ten_loai_xe"),
                        "branchId", key("b", r.get("ma_chi_nhanh")),
                        "seats", r.get("so_cho"),
                        "pricePerDay", r.get("gia_theo_ngay"),
                        "pricePerHour", r.get("gia_theo_gio"),
                        "km", r.get("so_km"),
                        "fuel", r.get("nhien_lieu_phan_tram"),
                        "image", s(r, "anh_dai_dien_url"),
                        "status", switch (s(r, "trang_thai")) {
                            case "san_sang" -> "ready";
                            case "dang_thue" -> "rented";
                            case "can_ve_sinh" -> "cleaning";
                            case "ngung_hoat_dong" -> "inactive";
                            default -> "maintenance";
                        }
                )).toList();

        String peopleSql = "SELECT t.ma_tai_khoan,t.ho_ten,t.so_dien_thoai,t.vai_tro,t.trang_thai,t.hang_gplx,t.ngay_tao,t.ly_do_khoa,t.ma_nguoi_khoa,t.ngay_khoa,(SELECT k.ho_ten FROM tai_khoan k WHERE k.ma_tai_khoan=t.ma_nguoi_khoa) locked_by_name,t.blacklist_chi_nhanh,t.blacklist_toan_he_thong,(t.can_doi_mat_khau=1 AND t.mat_khau_tam_ma_hoa IS NOT NULL) has_initial_password, (SELECT MIN(n.ma_chi_nhanh) FROM nhan_su_chi_nhanh n WHERE n.ma_tai_khoan=t.ma_tai_khoan AND n.dang_lam_viec=1) branch FROM tai_khoan t";
        var rawPeople = a.admin()
                ? rows(peopleSql)
                : rows(peopleSql + " WHERE EXISTS(SELECT 1 FROM nhan_su_chi_nhanh n WHERE n.ma_tai_khoan=t.ma_tai_khoan AND n.ma_chi_nhanh=? AND n.dang_lam_viec=1) OR EXISTS(SELECT 1 FROM don_thue d WHERE d.ma_khach_hang=t.ma_tai_khoan AND d.ma_chi_nhanh=?)",
                a.branch(), a.branch());

        var blacklist = new ArrayList< Map<String, Object> >();
        var people = rawPeople.stream().map(r -> {
            String uid = key("u", r.get("ma_tai_khoan"));
            for (var item : objects(r.get("blacklist_chi_nhanh"))) {
                if (a.admin() || key("b", a.branch()).equals(s(item, "branchId"))) {
                    blacklist.add(item);
                }
            }
            if (a.admin() && "danh_sach_den".equals(s(r, "trang_thai"))) {
                var global = objects(r.get("blacklist_toan_he_thong"));
                if (global.isEmpty()) {
                    blacklist.add(map(
                            "id", "global" + uid,
                            "personId", uid,
                            "branchId", "",
                            "source", "admin",
                            "reason", s(r, "ly_do_khoa"),
                            "evidence", "",
                            "createdAt", r.get("ngay_khoa") != null ? time(r.get("ngay_khoa")) : time(r.get("ngay_tao"))
                    ));
                } else {
                    blacklist.addAll(global);
                }
            }
            return map(
                    "id", uid,
                    "name", r.get("ho_ten"),
                    "phone", r.get("so_dien_thoai"),
                    "password", "",
                    "hasInitialPassword", a.admin() && Set.of("nhan_vien", "quan_ly").contains(s(r, "vai_tro")) && b(r, "has_initial_password"),
                    "role", switch (s(r, "vai_tro")) {
                        case "quan_tri" -> "admin";
                        case "quan_ly" -> "manager";
                        case "nhan_vien" -> "staff";
                        default -> "customer";
                    },
                    "branchId", key("b", r.get("branch")),
                    "active", "hoat_dong".equals(s(r, "trang_thai")),
                    "status", s(r, "trang_thai"),
                    "lockReason", s(r, "ly_do_khoa"),
                    "lockedBy", key("u", r.get("ma_nguoi_khoa")),
                    "lockedByName", s(r, "locked_by_name"),
                    "lockedAt", time(r.get("ngay_khoa")),
                    "licenseClass", s(r, "hang_gplx"),
                    "createdAt", time(r.get("ngay_tao"))
            );
        }).toList();

        // Lấy danh sách tài xế riêng của chi nhánh
        var drivers = a.admin() ? List.of() : rows("""
        SELECT
            ma_tai_xe,
            ma_chi_nhanh,
            ho_ten,
            hang_gplx,
            ngay_het_han,
            dang_hoat_dong
        FROM tai_xe
        WHERE ma_chi_nhanh = ?
        ORDER BY ho_ten, ma_tai_xe
        """, a.branch())
                                              .stream()
                                              .map(r -> map(
                                                      "id", key("tx", r.get("ma_tai_xe")),
                                                      "branchId", key("b", r.get("ma_chi_nhanh")),
                                                      "name", r.get("ho_ten"),
                                                      "grade", r.get("hang_gplx"),
                                                      "expiry", s(r, "ngay_het_han"),
                                                      "active", b(r, "dang_hoat_dong")
                                              )).toList();
        var rawOrders = scoped(a,
                "SELECT d.*,t.ho_ten,t.so_dien_thoai, v.ma_code, "
                + "(SELECT SUM(rv.so_tien) FROM giao_dich rv WHERE rv.ma_don=d.ma_don AND rv.trang_thai='cho_doi_soat') review_amount, "
                + "CASE WHEN k.trang_thai='da_duyet' AND (k.ngay_het_han_gplx IS NULL OR k.ngay_het_han_gplx<DATE(d.ngay_tra)) "
                + "THEN 'expired' ELSE k.trang_thai END AS booking_kyc "
                + "FROM don_thue d LEFT JOIN ho_so_kyc k ON k.ma_tai_khoan=d.ma_khach_hang JOIN tai_khoan t ON t.ma_tai_khoan=d.ma_khach_hang LEFT JOIN voucher v ON v.ma_voucher=d.ma_voucher WHERE 1=1",
                "d.ma_chi_nhanh");
        var bookings = new ArrayList< Map<String, Object> >();
        var tasks = new ArrayList< Map<String, Object> >();
        for (var r : rawOrders) {
            Object oid = r.get("ma_don");
            String bid = key("o", oid), branch = key("b", r.get("ma_chi_nhanh"));
            String status = switch (s(r, "trang_thai")) {
                case "cho_coc" -> "holding";
                case "da_coc" -> "deposited";
                case "da_xac_nhan" -> "kyc-approved";
                case "dang_thue" -> "rented";
                case "hoan_thanh" -> "completed";
                default -> "cancelled";
            };
            var totals = row(
                    "SELECT COALESCE(SUM(IF(loai_giao_dich='tien_coc',so_tien,0)),0) dep,COALESCE(SUM(IF(loai_giao_dich='tien_con_lai',so_tien,0)),0) bal,COALESCE(SUM(IF(loai_giao_dich='phu_phi',so_tien,0)),0) extra,COALESCE(SUM(IF(loai_giao_dich='hoan_tien',so_tien,0)),0) refund FROM giao_dich WHERE ma_don=? AND trang_thai='thanh_cong'",
                    oid);
            var o = map(
                    "id", bid,
                    "branchId", branch,
                    "vehicleId", key("v", r.get("ma_xe")),
                    "personId", key("u", r.get("ma_khach_hang")),
                    "name", r.get("ho_ten"),
                    "phone", r.get("so_dien_thoai"),
                    "start", time(r.get("ngay_nhan")),
                    "end", time(r.get("ngay_tra")),
                    "createdAt", time(r.get("ngay_dat")),
                    "expiresAt", time(r.get("gio_giu_cho_den")),
                    "service", "co_tai_xe".equals(s(r, "hinh_thuc")) ? "driver" : "self",
                    "addons", List.of(),
                    "voucher", s(r, "ma_code"),
                    "base", r.get("tien_thue_xe"),
                    "addonTotal", n(r, "tien_dich_vu") + n(r, "tien_tai_xe"),
                    "discount", r.get("tien_giam_gia"),
                    "total", r.get("tong_tien"),
                    "deposit", r.get("tien_coc"),
                    "balance", n(r, "tong_tien") - n(r, "tien_coc"),
                    "status", status,
                    "paidDeposit", totals.get("dep"),
                    "paidBalance", totals.get("bal"),
                    "paidExtra", totals.get("extra"),
                    "paidRefund", totals.get("refund"),
                    "forfeitedDeposit", status.equals("cancelled") ? Math.max(0, n(totals, "dep") - n(totals, "refund")) : 0,
                    "reviewAmount", r.get("review_amount"),
                    "handoverKyc", s(r, "booking_kyc"),
                    "returnStaffId", key("u", r.get("ma_nhan_vien_thu")),
                    "assignedStaffId", key("u", r.get("ma_nhan_vien_giao_nhan")),
                    "assignedDriverId", key("tx", r.get("ma_tai_xe")),
                    "invoiceIssued", count("SELECT COUNT(*) FROM hoa_don WHERE ma_don=? AND trang_thai='da_duyet'", oid) > 0
            );
            for (var bb : rows("SELECT * FROM bien_ban_giao_nhan WHERE ma_don=?", oid)) {
                var photos = strings(bb.get("anh_hien_trang_urls"));
                var record = map(
                        "km", bb.get("so_km"),
                        "fuel", bb.get("nhien_lieu_phan_tram"),
                        "at", time(bb.get("thoi_gian")),
                        "photo", photos.isEmpty() ? "" : photos.get(0),
                        "settled", b(bb, "da_xac_nhan"),
                        "collected", totals.get("bal"),
                        "extraFee", totals.get("extra"),
                        "refund", totals.get("refund"),
                        "otp", ""
                );
                boolean pickup = "giao".equals(s(bb, "loai_bien_ban"));
                if (b(bb, "da_xac_nhan")) {
                    String signer = key("u", bb.get("ma_nhan_vien"));
                    if (pickup) record.put("staffId", signer);
                    else o.put("checkoutStaffId", signer);
                }
                o.put(pickup ? "checkin" : "checkout", record);
            }
            bookings.add(o);
            if (r.get("ma_nhan_vien_giao_nhan") != null) {
                tasks.add(map(
                        "id", bid,
                        "bookingId", bid,
                        "staffId", o.get("assignedStaffId"),
                        "driverId", o.get("assignedDriverId"),
                        "branchId", branch,
                        "status", status.equals("completed") ? "done" : "assigned"
                ));
            }
        }

        var categories = new ArrayList< Map<String, Object> >();
        for (var r : rows("SELECT ma_hang_xe id,ten_hang_xe name FROM hang_xe")) {
            categories.add(map("id", key("h", r.get("id")), "name", r.get("name"), "group", "Hãng xe", "active", true));
        }
        for (var r : rows("SELECT ma_loai_xe id,ten_loai_xe name FROM loai_xe")) {
            categories.add(map("id", key("l", r.get("id")), "name", r.get("name"), "group", "Loại xe", "active", true));
        }
        for (var r : rows("SELECT * FROM dich_vu")) {
            categories.add(map("id", key("s", r.get("ma_dich_vu")), "name", r.get("ten_dich_vu"), "group", "Dịch vụ", "active", b(r, "dang_ap_dung"), "price", r.get("don_gia"), "unit", r.get("don_vi")));
        }

        var vouchers = scoped(a, "SELECT * FROM voucher WHERE 1=1", "ma_chi_nhanh").stream()
                .map(r -> map(
                        "id", key("vc", r.get("ma_voucher")),
                        "code", r.get("ma_code"),
                        "scope", r.get("ma_chi_nhanh") == null ? "global" : "branch",
                        "branchId", key("b", r.get("ma_chi_nhanh")),
                        "type", "phan_tram".equals(s(r, "kieu_giam")) ? "percent" : "fixed",
                        "value", r.get("gia_tri"),
                        "minSpend", r.get("don_toi_thieu"),
                        "quota", r.get("so_luot_toi_da") == null ? 4294967295L : r.get("so_luot_toi_da"),
                        "used", r.get("so_luot_da_dung"),
                        "start", time(r.get("ngay_bat_dau")),
                        "end", time(r.get("ngay_ket_thuc")),
                        "active", b(r, "dang_ap_dung")
                )).toList();

        var shifts = scoped(a, """
                SELECT l.*, t.ho_ten AS nhan_vien, q.ho_ten AS nguoi_duyet
                FROM lich_lam_viec l LEFT JOIN tai_khoan t ON t.ma_tai_khoan=l.ma_tai_khoan
                LEFT JOIN tai_khoan q ON q.ma_tai_khoan=l.ma_nguoi_xac_nhan
                WHERE 1=1
                """, "l.ma_chi_nhanh").stream()
                .map(r -> map(
                        "id", key("sh", r.get("ma_lich")),
                        "personName", s(r,"nhan_vien"),
                        "shiftNote", s(r,"noi_dung"),
                        "attendance", s(r,"trang_thai_cong"),
                        "actualStart", time(r.get("gio_vao_thuc_te")),
                        "actualEnd", time(r.get("gio_ra_thuc_te")),
                        "breakMinutes", r.get("phut_nghi"),
                        "attendanceNote", s(r,"ghi_chu_cong"),
                        "confirmedBy", s(r,"nguoi_duyet"),
                        "confirmedById", key("u",r.get("ma_nguoi_xac_nhan")),
                        "confirmedAt", time(r.get("thoi_gian_xac_nhan")),
                        "personId", key("u", r.get("ma_tai_khoan")),
                        "branchId", key("b", r.get("ma_chi_nhanh")),
                        "start", time(r.get("bat_dau")),
                        "end", time(r.get("ket_thuc"))
                )).toList();

        var maintenance = scoped(a, "SELECT m.* FROM lich_bao_duong m JOIN xe x USING(ma_xe) WHERE 1=1", "x.ma_chi_nhanh").stream()
                .map(r -> map(
                        "id", key("mt", r.get("ma_bao_duong")),
                        "vehicleId", key("v", r.get("ma_xe")),
                        "start", time(r.get("bat_dau")),
                        "end", time(r.get("ket_thuc")),
                        "description", r.get("ly_do"),
                        "cost", r.get("chi_phi_du_kien"),
                        "cancelled", "da_huy".equals(s(r, "trang_thai")),
                        "status", Set.of("hoan_tat", "da_huy").contains(s(r, "trang_thai")) ? "done" : "planned",
                        "canCancel", "du_kien".equals(s(r, "trang_thai")),
                        "photo", s(r, "anh_minh_chung_url")
                )).toList();

        var fees = scoped(a, "SELECT * FROM quy_dinh_phi WHERE ngay_xoa IS NULL", "ma_chi_nhanh").stream()
                .map(r -> map(
                        "id", key("f", r.get("ma_quy_dinh")),
                        "branchId", key("b", r.get("ma_chi_nhanh")),
                        "kind", r.get("nhom_phi"),
                        "name", r.get("ten_phi"),
                        "amount", r.get("so_tien_co_dinh"),
                        "active", b(r, "dang_ap_dung")
                )).toList();

        var reviews = scoped(a, "SELECT g.*,d.ma_khach_hang FROM danh_gia g JOIN don_thue d USING(ma_don) WHERE 1=1", "d.ma_chi_nhanh").stream()
                .map(r -> map(
                        "id", key("r", r.get("ma_danh_gia")),
                        "bookingId", key("o", r.get("ma_don")),
                        "personId", key("u", r.get("ma_khach_hang")),
                        "stars", r.get("so_sao"),
                        "comment", s(r, "noi_dung"),
                        "images", strings(r.get("anh_danh_gia_urls")),
                        "reply", s(r, "phan_hoi_quan_ly")
                )).toList();

        var cfg = row("SELECT * FROM cau_hinh_he_thong WHERE ma_cau_hinh=1");
        var settings = map(
                "holdMinutes", cfg.get("giu_cho_phut"),
                "cleaningBufferMinutes", cfg.get("dem_ve_sinh_phut"),
                "selfLeadHours", cfg.get("dat_truoc_tu_lai_gio"),
                "driverLeadHours", cfg.get("dat_truoc_co_tai_xe_gio"),
                "minRentalHours", cfg.get("thue_toi_thieu_gio"),
                "depositPercent", cfg.get("phan_tram_coc"),
                "kmPerDay", cfg.get("km_moi_ngay"),
                "refundEarlyHours", cfg.get("nguong_hoan_gio"),
                "earlyRefundPerHour", cfg.get("hoan_moi_gio")
        );
        var ai = map(
                "model", s(cfg, "mo_hinh_chatbot"),
                "prompt", s(cfg, "huong_dan_chatbot"),
                "enabled", b(cfg, "chatbot_bat")
        );
        var banners = rows("SELECT * FROM banner ORDER BY thu_tu,ma_banner LIMIT 1");
        var banner = banners.isEmpty()
                ? map("heading", "", "subtitle", "", "image", "", "enabled", false)
                : map(
                "heading", s(banners.get(0), "tieu_de"),
                "subtitle", s(banners.get(0), "mo_ta"),
                "image", s(banners.get(0), "anh_banner_url"),
                "enabled", b(banners.get(0), "dang_hien")
        );

        return map(
                "branches", branches,
                "vehicles", vehicles,
                "people", people,
                "drivers", drivers,
                "bookings", bookings,
                "tasks", tasks,
                "vouchers", vouchers,
                "shifts", shifts,
                "maintenance", maintenance,
                "fees", fees,
                "reviews", reviews,
                "archive", List.of(),
                "contracts", scoped(a, "SELECT booking_id,body,accepted_at,accepted_by FROM hop_dong WHERE 1=1", "branch_id"),
                "blacklist", blacklist,
                "categories", categories,
                "settings", settings,
                "ai", ai,
                "banner", banner,
                "kycs", List.of()
        );
    }
}
