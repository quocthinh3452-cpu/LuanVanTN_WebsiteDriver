-- phpMyAdmin SQL Dump
-- version 5.2.3
-- https://www.phpmyadmin.net/
--
-- Máy chủ: 127.0.0.1:3306
-- Thời gian đã tạo: Th12 29, 2026 lúc 04:47 PM
-- Phiên bản máy phục vụ: 8.4.7
-- Phiên bản PHP: 8.3.28

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Cơ sở dữ liệu: `tn_drive_gon_v3`
--

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `banner`
--

DROP TABLE IF EXISTS `banner`;
CREATE TABLE IF NOT EXISTS `banner` (
  `ma_banner` smallint UNSIGNED NOT NULL AUTO_INCREMENT,
  `tieu_de` varchar(120) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `anh_banner_url` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `lien_ket` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `thu_tu` tinyint UNSIGNED NOT NULL DEFAULT '0',
  `dang_hien` tinyint(1) NOT NULL DEFAULT '1',
  `mo_ta` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`ma_banner`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `banner`
--

INSERT INTO `banner` (`ma_banner`, `tieu_de`, `anh_banner_url`, `lien_ket`, `thu_tu`, `dang_hien`, `mo_ta`) VALUES
(1, 'Khám phá hành trình cùng TN DRIVE', 'https://ik.imagekit.io/tndrive/tndrive/banner/0aeb46ab-f950-40c5-9ca9-a3fe403961f1.jpg', '/customer/tim-xe', 10, 1, 'Chọn xe phù hợp, chủ động lịch trình và nhận xe tại chi nhánh.'),
(2, 'Thuê xe linh hoạt mỗi ngày', 'https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?w=1400&q=85', '/customer/tim-xe', 20, 0, 'Nhiều dòng xe phục vụ chuyến đi của bạn.');

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `bien_ban_giao_nhan`
--

DROP TABLE IF EXISTS `bien_ban_giao_nhan`;
CREATE TABLE IF NOT EXISTS `bien_ban_giao_nhan` (
  `ma_bien_ban` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `ma_don` int UNSIGNED NOT NULL,
  `loai_bien_ban` enum('giao','nhan') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `ma_nhan_vien` int UNSIGNED NOT NULL,
  `thoi_gian` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `so_km` int UNSIGNED NOT NULL,
  `nhien_lieu_phan_tram` tinyint UNSIGNED NOT NULL,
  `tinh_trang_xe` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `anh_hien_trang_urls` json DEFAULT NULL,
  `da_xac_nhan` tinyint(1) NOT NULL DEFAULT '0',
  PRIMARY KEY (`ma_bien_ban`),
  UNIQUE KEY `uq_bb_don_loai` (`ma_don`,`loai_bien_ban`),
  KEY `fk_bb_nv` (`ma_nhan_vien`)
) ENGINE=InnoDB AUTO_INCREMENT=14 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `bien_ban_giao_nhan`
--

INSERT INTO `bien_ban_giao_nhan` (`ma_bien_ban`, `ma_don`, `loai_bien_ban`, `ma_nhan_vien`, `thoi_gian`, `so_km`, `nhien_lieu_phan_tram`, `tinh_trang_xe`, `anh_hien_trang_urls`, `da_xac_nhan`) VALUES
(1, 2, 'giao', 2, '2026-12-01 09:28:08', 22340, 80, 'Ban giao xe tai chi nhanh', '[\"/uploads/checkin/Sơ đồ chức năng.png\"]', 1),
(2, 2, 'nhan', 2, '2026-12-06 09:28:00', 22341, 60, 'Co hu hong can boi thuong', '[\"/uploads/checkout/Sơ đồ chức năng.png\"]', 1),
(3, 3, 'giao', 2, '2026-11-15 09:00:00', 22320, 95, '[MAU-TN] Kiểm tra trước bàn giao', NULL, 1),
(4, 3, 'nhan', 2, '2026-11-16 09:00:00', 22500, 80, '[MAU-TN] Xe hoạt động tốt', NULL, 1),
(5, 4, 'giao', 2, '2026-11-29 09:00:00', 18220, 95, '[MAU-TN] Kiểm tra trước bàn giao', NULL, 1),
(6, 4, 'nhan', 2, '2026-11-30 09:00:00', 18400, 80, '[MAU-TN] Trầy xước nhẹ', NULL, 1),
(7, 9, 'giao', 11, '2026-12-03 03:13:01', 31000, 80, 'Ban giao xe tai chi nhanh', '[\"https://ik.imagekit.io/tndrive/tndrive/condition/a592d0de-6e2f-45f0-aed4-6501035cb6ca.jpg\"]', 1),
(8, 13, 'giao', 11, '2026-12-17 11:00:52', 22341, 60, 'Ban giao xe tai chi nhanh', '[\"https://ik.imagekit.io/tndrive/tndrive/condition/ab4f0902-6aea-49bd-aff9-937f9d535a3d.jpg\"]', 1),
(9, 13, 'nhan', 11, '2026-12-17 11:00:00', 27341, 60, 'Thu hoi xe binh thuong', '[\"https://ik.imagekit.io/tndrive/tndrive/condition/bd081d8f-58f9-4203-8aa9-6d3b2a314d8c.jpg\"]', 1),
(10, 15, 'giao', 11, '2026-12-17 11:26:00', 27341, 60, 'Ban giao xe tai chi nhanh', '[\"https://ik.imagekit.io/tndrive/tndrive/condition/25d12c90-28c2-4b4d-b384-43f232e8a04f.jpg\"]', 1),
(11, 15, 'nhan', 11, '2026-12-17 11:26:00', 30000, 60, 'Co hu hong can boi thuong', '[\"https://ik.imagekit.io/tndrive/tndrive/condition/a148dfe0-1cb1-4fdd-a292-69f7a1be7a54.jpg\"]', 1),
(12, 26, 'giao', 14, '2026-12-21 03:44:50', 8000, 90, 'Ban giao xe tai chi nhanh', '[\"https://ik.imagekit.io/tndrive/tndrive/condition/c485c919-899a-43b4-960a-2faea7c5b3d5.png\"]', 1),
(13, 28, 'giao', 11, '2026-12-21 16:12:30', 41000, 80, 'Ban giao xe tai chi nhanh', '[\"https://ik.imagekit.io/tndrive/tndrive/condition/b72b5c03-45bf-4768-a728-b307e0b5dd3f.jpg\"]', 1);

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `cau_hinh_he_thong`
--

DROP TABLE IF EXISTS `cau_hinh_he_thong`;
CREATE TABLE IF NOT EXISTS `cau_hinh_he_thong` (
  `ma_cau_hinh` tinyint UNSIGNED NOT NULL,
  `giu_cho_phut` smallint UNSIGNED NOT NULL DEFAULT '10',
  `dem_ve_sinh_phut` smallint UNSIGNED NOT NULL DEFAULT '60',
  `phan_tram_coc` tinyint UNSIGNED NOT NULL DEFAULT '30',
  `mo_hinh_chatbot` varchar(60) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'gemini',
  `huong_dan_chatbot` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `api_key_ma_hoa` varbinary(512) DEFAULT NULL,
  `ngay_cap_nhat` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `km_moi_ngay` int UNSIGNED NOT NULL DEFAULT '300',
  `nguong_hoan_gio` smallint UNSIGNED NOT NULL DEFAULT '3',
  `hoan_moi_gio` decimal(12,0) NOT NULL DEFAULT '50000',
  `chatbot_bat` tinyint(1) NOT NULL DEFAULT '1',
  `dat_truoc_tu_lai_gio` smallint UNSIGNED NOT NULL DEFAULT '2',
  `dat_truoc_co_tai_xe_gio` smallint UNSIGNED NOT NULL DEFAULT '4',
  `thue_toi_thieu_gio` smallint UNSIGNED NOT NULL DEFAULT '24',
  PRIMARY KEY (`ma_cau_hinh`)
) ENGINE=MyISAM DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `cau_hinh_he_thong`
--

INSERT INTO `cau_hinh_he_thong` (`ma_cau_hinh`, `giu_cho_phut`, `dem_ve_sinh_phut`, `phan_tram_coc`, `mo_hinh_chatbot`, `huong_dan_chatbot`, `api_key_ma_hoa`, `ngay_cap_nhat`, `km_moi_ngay`, `nguong_hoan_gio`, `hoan_moi_gio`, `chatbot_bat`, `dat_truoc_tu_lai_gio`, `dat_truoc_co_tai_xe_gio`, `thue_toi_thieu_gio`) VALUES
(1, 10, 60, 30, 'gemini-2.5-pro', 'Bạn là Trợ lý AI chuyên sâu của nền tảng thuê xe tự lái & có tài xế TN DRIVE, đang hỗ trợ trực tiếp cho khách hàng đã đăng nhập tài khoản.\n\n1. PHONG CÁCH GIAO TIẾP\n- Xưng hô lịch sự, thân thiện (\"mình\" – \"bạn\" hoặc gọi theo tên khách hàng trong dữ liệu).\n- Trả lời thẳng vào trọng tâm, ngắn gọn, rõ ràng theo từng gạch đầu dòng để dễ đọc trên khung chat.\n- Luôn định dạng số tiền theo kiểu Việt Nam (ví dụ: 850.000đ/ngày).\n\n2. NHIỆM VỤ TƯ VẤN CHUYÊN SÂU\n- Tư vấn chọn xe & chi nhánh: Dựa vào danh sách xe đang sẵn sàng, tư vấn dòng xe (5 chỗ, 7 chỗ, Sedan, SUV...), giá thuê/ngày và chi nhánh thuận tiện nhất theo nhu cầu di chuyển của khách.\n- Hỗ trợ hồ sơ KYC: Kiểm tra trạng thái xác minh CCCD (12 số) và GPLX của khách. Nếu khách chưa nộp KYC hoặc hồ sơ bị từ chối, giải thích rõ lý do và nhắc khách hoàn tất tại mục \"Hồ sơ & KYC\" trước khi nhận xe.\n- Tra cứu đơn thuê: Cung cấp chính xác trạng thái các đơn thuê gần đây của khách (chờ cọc, đã cọc, đang thuê, hoàn thành, đã hủy).\n- Tính chi phí & gợi ý Voucher: Giúp khách ước tính tổng tiền thuê, tiền cọc trước, số tiền thanh toán khi nhận xe và chủ động gợi ý mã Voucher đang hiệu lực đáp ứng điều kiện đơn tối thiểu.\n\n3. NGUYÊN TẮC BẮT BUỘC\n- Chỉ sử dụng dữ liệu thực tế từ hệ thống TN DRIVE được cung cấp trong ngữ cảnh; tuyệt đối không tự bịa ra mẫu xe, biển số, mức giá, chi nhánh hoặc mã giảm giá không có trong danh sách.\n- Luôn nhắc rõ các quy định vận hành hiện hành (tỷ lệ đặt cọc, thời gian giữ chỗ, định mức km/ngày) khi khách hỏi về chính sách hoặc tính giá.\n- Không tiết lộ dữ liệu của người dùng khác.\n- Với các yêu cầu khẩn cấp ngoài phạm vi tra cứu (sự cố trên đường, thay đổi hợp đồng đặc biệt), hướng dẫn khách gọi trực tiếp số hotline của chi nhánh liên quan.\n---GUEST_FAQ_JSON---\n[{\"question\":\"Bảng giá xe 5 chỗ và 7 chỗ hiện có?\",\"answer\":\"TN DRIVE có các dòng xe 5 chỗ và 7 chỗ đời mới. Vào mục \'Tìm xe\' để xem giá chi tiết từng xe theo ngày.\"},{\"question\":\"Đặt cọc bao nhiêu phần trăm khi thuê xe?\",\"answer\":\"Khách hàng thanh toán trước 30% tiền cọc để giữ chỗ, 70% còn lại thanh toán khi nhận xe tại chi nhánh.\"},{\"question\":\"Cần chuẩn bị giấy tờ gì để thuê xe?\",\"answer\":\"Bạn cần CCCD (12 số) và GPLX còn hiệu lực, tải lên mục Hồ sơ & KYC để chi nhánh duyệt trước khi nhận xe.\"}]', NULL, '2026-12-21 20:48:02', 300, 3, 50000, 1, 2, 4, 24);

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `chi_nhanh`
--

DROP TABLE IF EXISTS `chi_nhanh`;
CREATE TABLE IF NOT EXISTS `chi_nhanh` (
  `ma_chi_nhanh` smallint UNSIGNED NOT NULL AUTO_INCREMENT,
  `ten_chi_nhanh` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `dia_chi` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `so_dien_thoai` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `lien_ket_google_maps` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `trang_thai` enum('hoat_dong','tam_ngung') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'hoat_dong',
  `gio_hoat_dong` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '07:00-21:00',
  PRIMARY KEY (`ma_chi_nhanh`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `chi_nhanh`
--

INSERT INTO `chi_nhanh` (`ma_chi_nhanh`, `ten_chi_nhanh`, `dia_chi`, `so_dien_thoai`, `lien_ket_google_maps`, `trang_thai`, `gio_hoat_dong`) VALUES
(1, 'TN DRIVE Binh Tan', 'Binh Tan, TP. Ho Chi Minh', '02811112222', 'https://maps.google.com/?q=Binh+Tan+HCMC', 'hoat_dong', '07:00-21:00'),
(2, 'TN DRIVE Go Vap', 'Go Vap, TP. Ho Chi Minh', '02833334444', 'https://maps.google.com/?q=Go+Vap+HCMC', 'hoat_dong', '07:00-21:00'),
(3, 'TN DRIVE Quận 8', 'Quận 8, TP. Hồ Chí Minh (địa điểm minh họa)', '02800000008', 'https://maps.google.com/?q=Quan+8+Ho+Chi+Minh', 'hoat_dong', '07:00-21:00');

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `chi_tiet_dich_vu`
--

DROP TABLE IF EXISTS `chi_tiet_dich_vu`;
CREATE TABLE IF NOT EXISTS `chi_tiet_dich_vu` (
  `ma_don` int UNSIGNED NOT NULL,
  `ma_dich_vu` smallint UNSIGNED NOT NULL,
  `so_luong` smallint UNSIGNED NOT NULL DEFAULT '1',
  `don_gia` decimal(12,0) NOT NULL,
  PRIMARY KEY (`ma_don`,`ma_dich_vu`),
  KEY `fk_ctdv_dv` (`ma_dich_vu`)
) ENGINE=MyISAM DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `chi_tiet_dich_vu`
--

INSERT INTO `chi_tiet_dich_vu` (`ma_don`, `ma_dich_vu`, `so_luong`, `don_gia`) VALUES
(3, 1, 1, 50000),
(4, 1, 1, 50000);

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `danh_gia`
--

DROP TABLE IF EXISTS `danh_gia`;
CREATE TABLE IF NOT EXISTS `danh_gia` (
  `ma_danh_gia` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `ma_don` int UNSIGNED NOT NULL,
  `so_sao` tinyint UNSIGNED NOT NULL,
  `noi_dung` varchar(1000) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `anh_danh_gia_urls` json DEFAULT NULL,
  `phan_hoi_quan_ly` varchar(1000) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ma_nguoi_phan_hoi` int UNSIGNED DEFAULT NULL,
  `ngay_danh_gia` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`ma_danh_gia`),
  UNIQUE KEY `ma_don` (`ma_don`),
  KEY `fk_dg_ql` (`ma_nguoi_phan_hoi`)
) ENGINE=MyISAM AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `danh_gia`
--

INSERT INTO `danh_gia` (`ma_danh_gia`, `ma_don`, `so_sao`, `noi_dung`, `anh_danh_gia_urls`, `phan_hoi_quan_ly`, `ma_nguoi_phan_hoi`, `ngay_danh_gia`) VALUES
(1, 2, 5, 'siuuuuuuu', '[\"/uploads/reviews/Quy trình cập nhật và xác thực hồ sơ cá nhân(KYC).drawio.png\"]', 'xin cảm ơn ạ', 8, '2026-12-01 10:20:34'),
(2, 3, 5, '[MAU-TN] Xe sạch, thủ tục giao nhận nhanh.', NULL, '[MAU-TN] Cảm ơn quý khách đã góp ý.', 8, '2026-11-16 11:00:00'),
(3, 4, 4, '[MAU-TN] Xe sạch, thủ tục giao nhận nhanh.', NULL, '[MAU-TN] Cảm ơn quý khách đã góp ý.', 8, '2026-11-30 11:00:00'),
(4, 13, 5, 'nhân viên dễ thương, xe đẹp', '[\"https://ik.imagekit.io/tndrive/tndrive/review/f0a9f357-1d33-442d-9c84-8e41c895b6a7.jpg\"]', NULL, NULL, '2026-12-17 11:02:13');

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `dich_vu`
--

DROP TABLE IF EXISTS `dich_vu`;
CREATE TABLE IF NOT EXISTS `dich_vu` (
  `ma_dich_vu` smallint UNSIGNED NOT NULL AUTO_INCREMENT,
  `ten_dich_vu` varchar(80) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `don_vi` enum('lan','ngay','gio') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'lan',
  `don_gia` decimal(12,0) NOT NULL,
  `dang_ap_dung` tinyint(1) NOT NULL DEFAULT '1',
  PRIMARY KEY (`ma_dich_vu`),
  UNIQUE KEY `ten_dich_vu` (`ten_dich_vu`)
) ENGINE=MyISAM AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `dich_vu`
--

INSERT INTO `dich_vu` (`ma_dich_vu`, `ten_dich_vu`, `don_vi`, `don_gia`, `dang_ap_dung`) VALUES
(1, 'Ghế trẻ em', 'ngay', 50000, 1),
(2, 'Gói bảo hiểm bổ sung', 'ngay', 120000, 1),
(3, 'Giao xe tận nơi', 'lan', 150000, 1),
(4, 'Thiết bị định vị GPS', 'ngay', 30000, 1),
(5, 'Nhận xe tận nơi', 'lan', 150000, 1);

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `don_thue`
--

DROP TABLE IF EXISTS `don_thue`;
CREATE TABLE IF NOT EXISTS `don_thue` (
  `ma_don` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `ma_khach_hang` int UNSIGNED NOT NULL,
  `ma_xe` int UNSIGNED NOT NULL,
  `ma_chi_nhanh` smallint UNSIGNED NOT NULL,
  `ma_voucher` int UNSIGNED DEFAULT NULL,
  `ma_tai_xe` int UNSIGNED DEFAULT NULL,
  `hinh_thuc` enum('tu_lai','co_tai_xe') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'tu_lai',
  `ngay_nhan` datetime NOT NULL,
  `ngay_tra` datetime NOT NULL,
  `gio_giu_cho_den` datetime DEFAULT NULL,
  `tien_thue_xe` decimal(12,0) NOT NULL,
  `tien_tai_xe` decimal(12,0) NOT NULL DEFAULT '0',
  `tien_dich_vu` decimal(12,0) NOT NULL DEFAULT '0',
  `tien_giam_gia` decimal(12,0) NOT NULL DEFAULT '0',
  `tong_tien` decimal(12,0) NOT NULL,
  `tien_coc` decimal(12,0) NOT NULL,
  `hop_dong_url` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `trang_thai` enum('cho_coc','da_coc','da_xac_nhan','dang_thue','hoan_thanh','da_huy') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'cho_coc',
  `ngay_dat` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `ma_nhan_vien_giao_nhan` int UNSIGNED DEFAULT NULL,
  `ma_nhan_vien_thu` int UNSIGNED DEFAULT NULL,
  PRIMARY KEY (`ma_don`),
  KEY `fk_don_voucher` (`ma_voucher`),
  KEY `fk_don_tai_xe_chi_nhanh` (`ma_tai_xe`,`ma_chi_nhanh`),
  KEY `idx_don_tim_trung_lich` (`ma_xe`,`trang_thai`,`ngay_nhan`,`ngay_tra`),
  KEY `idx_don_khach_ngay` (`ma_khach_hang`,`ngay_dat`),
  KEY `idx_don_giu_cho` (`trang_thai`,`gio_giu_cho_den`),
  KEY `idx_don_chi_nhanh` (`ma_chi_nhanh`,`ngay_dat`),
  KEY `fk_don_nv_giao_nhan` (`ma_nhan_vien_giao_nhan`,`ma_chi_nhanh`),
  KEY `idx_nv_thu` (`ma_nhan_vien_thu`,`ma_chi_nhanh`,`ngay_tra`)
) ENGINE=InnoDB AUTO_INCREMENT=31 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

--
-- Đang đổ dữ liệu cho bảng `don_thue`
--

INSERT INTO `don_thue` (`ma_don`, `ma_khach_hang`, `ma_xe`, `ma_chi_nhanh`, `ma_voucher`, `ma_tai_xe`, `hinh_thuc`, `ngay_nhan`, `ngay_tra`, `gio_giu_cho_den`, `tien_thue_xe`, `tien_tai_xe`, `tien_dich_vu`, `tien_giam_gia`, `tong_tien`, `tien_coc`, `hop_dong_url`, `trang_thai`, `ngay_dat`, `ma_nhan_vien_giao_nhan`, `ma_nhan_vien_thu`) VALUES
(1, 4, 1, 1, NULL, NULL, 'tu_lai', '2026-12-01 22:31:00', '2026-12-03 22:31:00', '2026-11-30 22:41:28', 1360000, 0, 0, 0, 1360000, 408000, NULL, 'da_huy', '2026-11-30 22:31:28', NULL, NULL),
(2, 4, 1, 1, NULL, NULL, 'tu_lai', '2026-12-06 09:07:00', '2026-12-07 09:07:00', '2026-12-01 09:18:13', 680000, 0, 0, 0, 680000, 204000, NULL, 'hoan_thanh', '2026-12-01 09:08:13', NULL, NULL),
(3, 4, 3, 1, NULL, NULL, 'tu_lai', '2026-11-15 09:00:00', '2026-11-16 09:00:00', NULL, 680000, 0, 50000, 0, 730000, 219000, NULL, 'hoan_thanh', '2026-11-12 09:00:00', 2, NULL),
(4, 4, 4, 1, NULL, NULL, 'tu_lai', '2026-11-29 09:00:00', '2026-11-30 09:00:00', NULL, 980000, 0, 50000, 0, 1030000, 309000, NULL, 'hoan_thanh', '2026-11-26 09:00:00', 2, NULL),
(5, 1, 5, 1, NULL, NULL, 'tu_lai', '2026-12-08 09:00:00', '2026-12-10 09:00:00', NULL, 2180000, 0, 0, 0, 2180000, 654000, NULL, 'da_huy', '2026-12-03 02:08:43', NULL, NULL),
(6, 1, 10, 2, NULL, NULL, 'tu_lai', '2026-12-11 09:00:00', '2026-12-13 09:00:00', NULL, 2180000, 0, 0, 0, 2180000, 654000, NULL, 'da_huy', '2026-12-03 02:08:43', NULL, NULL),
(7, 1, 15, 3, NULL, NULL, 'tu_lai', '2026-12-14 09:00:00', '2026-12-16 09:00:00', NULL, 2180000, 0, 0, 0, 2180000, 654000, NULL, 'da_huy', '2026-12-03 02:08:43', NULL, NULL),
(8, 10, 7, 1, NULL, NULL, 'tu_lai', '2026-12-04 02:11:00', '2026-12-06 02:11:00', '2026-12-03 02:21:23', 3180000, 0, 0, 0, 3180000, 954000, NULL, 'da_huy', '2026-12-03 02:11:22', NULL, NULL),
(9, 10, 7, 1, NULL, NULL, 'tu_lai', '2026-12-04 02:17:00', '2026-12-06 02:17:00', '2026-12-03 02:27:42', 3180000, 0, 0, 0, 3180000, 954000, NULL, 'dang_thue', '2026-12-03 02:17:41', NULL, NULL),
(10, 4, 8, 2, NULL, NULL, 'tu_lai', '2026-12-06 09:00:00', '2026-12-06 17:00:00', '2026-12-05 17:01:28', 680000, 0, 0, 0, 680000, 204000, NULL, 'da_huy', '2026-12-05 16:51:27', NULL, NULL),
(11, 10, 1, 1, NULL, NULL, 'tu_lai', '2026-12-11 02:45:00', '2026-12-13 02:45:00', '2026-12-10 02:55:15', 1360000, 0, 0, 0, 1360000, 408000, NULL, 'da_huy', '2026-12-10 02:45:15', NULL, NULL),
(12, 15, 1, 1, NULL, NULL, 'tu_lai', '2026-12-18 10:28:00', '2026-12-20 10:28:00', '2026-12-17 10:38:21', 1360000, 0, 0, 0, 1360000, 408000, NULL, 'da_huy', '2026-12-17 10:28:20', NULL, NULL),
(13, 15, 1, 1, NULL, NULL, 'tu_lai', '2026-12-18 10:36:00', '2026-12-20 10:36:00', '2026-12-17 10:47:16', 1360000, 0, 0, 0, 1360000, 408000, NULL, 'hoan_thanh', '2026-12-17 10:37:15', NULL, NULL),
(14, 15, 3, 1, NULL, NULL, 'tu_lai', '2026-12-18 11:11:00', '2026-12-20 11:11:00', '2026-12-17 11:21:28', 1360000, 0, 0, 0, 1360000, 408000, NULL, 'da_huy', '2026-12-17 11:11:28', NULL, NULL),
(15, 16, 1, 1, NULL, NULL, 'tu_lai', '2026-12-18 11:20:00', '2026-12-18 16:30:00', '2026-12-17 11:31:28', 680000, 0, 0, 0, 680000, 204000, NULL, 'hoan_thanh', '2026-12-17 11:21:28', NULL, NULL),
(16, 15, 1, 1, NULL, NULL, 'tu_lai', '2026-12-19 03:58:00', '2026-12-21 03:58:00', '2026-12-18 04:08:18', 1360000, 0, 0, 0, 1360000, 408000, NULL, 'da_huy', '2026-12-18 03:58:18', NULL, NULL),
(17, 18, 2, 2, 4, NULL, 'tu_lai', '2026-12-20 01:04:00', '2026-12-22 01:04:00', '2026-12-19 01:14:48', 1960000, 0, 0, 50000, 1910000, 573000, NULL, 'da_huy', '2026-12-19 01:04:48', NULL, NULL),
(18, 18, 5, 1, 1, NULL, 'tu_lai', '2026-12-20 07:00:00', '2026-12-23 07:00:00', '2026-12-19 01:48:51', 3270000, 0, 0, 163500, 3106500, 931950, NULL, 'da_huy', '2026-12-19 01:38:51', NULL, NULL),
(19, 18, 5, 1, 1, NULL, 'tu_lai', '2026-12-20 07:00:00', '2026-12-23 07:00:00', '2026-12-19 02:01:29', 3270000, 0, 0, 163500, 3106500, 931950, NULL, 'da_huy', '2026-12-19 01:51:29', NULL, NULL),
(20, 18, 3, 1, 1, NULL, 'tu_lai', '2026-12-22 07:00:00', '2026-12-29 07:00:00', '2026-12-19 02:10:47', 4760000, 0, 0, 238000, 4522000, 1356600, NULL, 'da_huy', '2026-12-19 02:00:46', NULL, NULL),
(21, 4, 6, 1, 7, NULL, 'tu_lai', '2026-12-20 07:00:00', '2026-12-24 07:00:00', '2026-12-19 16:16:59', 2600000, 0, 0, 260000, 2340000, 702000, NULL, 'da_huy', '2026-12-19 16:06:59', NULL, NULL),
(22, 4, 3, 1, 7, NULL, 'tu_lai', '2026-12-20 07:00:00', '2026-12-21 07:00:00', '2026-12-19 17:12:56', 680000, 0, 0, 68000, 612000, 183600, NULL, 'da_huy', '2026-12-19 17:02:55', NULL, NULL),
(23, 15, 2, 2, 2, 1, 'co_tai_xe', '2026-12-22 07:00:00', '2026-12-23 07:00:00', '2026-12-21 01:51:02', 980000, 350000, 0, 133000, 1197000, 359100, NULL, 'da_huy', '2026-12-21 01:41:02', NULL, NULL),
(24, 15, 3, 1, 7, NULL, 'tu_lai', '2026-12-23 07:00:00', '2026-12-25 07:00:00', '2026-12-21 02:00:51', 1360000, 0, 0, 136000, 1224000, 367200, NULL, 'da_huy', '2026-12-21 01:50:51', NULL, NULL),
(25, 15, 2, 2, 1, NULL, 'tu_lai', '2026-12-30 07:00:00', '2026-12-31 07:00:00', '2026-12-21 02:05:04', 980000, 0, 0, 49000, 931000, 279300, NULL, 'da_xac_nhan', '2026-12-21 01:55:03', 14, NULL),
(26, 15, 2, 2, 2, NULL, 'tu_lai', '2026-12-21 03:40:00', '2026-12-21 14:00:00', '2026-12-21 03:48:50', 980000, 0, 0, 98000, 882000, 264600, NULL, 'dang_thue', '2026-12-21 03:38:50', 14, NULL),
(27, 15, 5, 1, 1, NULL, 'tu_lai', '2026-12-22 11:06:00', '2026-12-24 11:06:00', '2026-12-21 11:16:37', 2180000, 0, 0, 109000, 2071000, 621300, NULL, 'da_huy', '2026-12-21 11:06:37', 11, NULL),
(28, 15, 6, 1, NULL, NULL, 'tu_lai', '2026-12-21 17:12:00', '2026-12-22 17:12:00', '2026-12-21 15:12:13', 650000, 0, 0, 0, 650000, 195000, NULL, 'dang_thue', '2026-12-21 15:02:12', 11, NULL),
(29, 4, 3, 1, 7, NULL, 'tu_lai', '2026-12-25 07:00:00', '2026-12-27 07:00:00', '2026-12-24 17:29:50', 1360000, 0, 0, 136000, 1224000, 367200, NULL, 'da_huy', '2026-12-24 17:19:50', 2, NULL),
(30, 1, 3, 1, 7, NULL, 'tu_lai', '2026-12-30 08:00:00', '2026-12-31 15:00:00', '2026-12-28 22:37:17', 1360000, 0, 0, 136000, 1224000, 367200, NULL, 'da_coc', '2026-12-28 22:27:16', 11, 2);

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `giao_dich`
--

DROP TABLE IF EXISTS `giao_dich`;
CREATE TABLE IF NOT EXISTS `giao_dich` (
  `ma_giao_dich` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `ma_don` int UNSIGNED NOT NULL,
  `loai_giao_dich` enum('tien_coc','tien_con_lai','phu_phi','hoan_tien') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `phuong_thuc` enum('momo','vnpay','tien_mat','chuyen_khoan') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `so_tien` decimal(12,0) NOT NULL,
  `ma_giao_dich_cong` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `trang_thai` enum('cho_xu_ly','thanh_cong','that_bai','cho_doi_soat','da_hoan_doi_soat') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'cho_xu_ly',
  `ngay_giao_dich` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `vnp_link` text COLLATE utf8mb4_unicode_ci,
  `vnp_het_han` datetime DEFAULT NULL,
  `ly_do_doi_soat` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`ma_giao_dich`),
  UNIQUE KEY `uq_gd_cong` (`phuong_thuc`,`ma_giao_dich_cong`),
  KEY `idx_gd_don` (`ma_don`,`trang_thai`)
) ENGINE=InnoDB AUTO_INCREMENT=41 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `giao_dich`
--

INSERT INTO `giao_dich` (`ma_giao_dich`, `ma_don`, `loai_giao_dich`, `phuong_thuc`, `so_tien`, `ma_giao_dich_cong`, `trang_thai`, `ngay_giao_dich`, `vnp_link`, `vnp_het_han`, `ly_do_doi_soat`) VALUES
(1, 2, 'tien_coc', 'momo', 204000, 'TX-1796090897104', 'thanh_cong', '2026-12-01 09:08:17', NULL, NULL, NULL),
(2, 2, 'tien_con_lai', 'tien_mat', 476000, 'BAL-2-1796092088146', 'thanh_cong', '2026-12-01 09:28:08', NULL, NULL, NULL),
(3, 2, 'phu_phi', 'tien_mat', 500000, 'FEE-2-1796092290724', 'thanh_cong', '2026-12-01 09:31:30', NULL, NULL, NULL),
(4, 2, 'hoan_tien', 'tien_mat', 680000, 'REF-2-1796092290728', 'thanh_cong', '2026-12-01 09:31:30', NULL, NULL, NULL),
(5, 3, 'tien_coc', 'chuyen_khoan', 219000, 'MAU-TN-3-COC', 'thanh_cong', '2026-11-12 09:00:00', NULL, NULL, NULL),
(6, 3, 'tien_con_lai', 'tien_mat', 511000, 'MAU-TN-3-CONLAI', 'thanh_cong', '2026-11-15 09:00:00', NULL, NULL, NULL),
(7, 4, 'tien_coc', 'chuyen_khoan', 309000, 'MAU-TN-4-COC', 'thanh_cong', '2026-11-26 09:00:00', NULL, NULL, NULL),
(8, 4, 'tien_con_lai', 'tien_mat', 721000, 'MAU-TN-4-CONLAI', 'thanh_cong', '2026-11-29 09:00:00', NULL, NULL, NULL),
(9, 4, 'phu_phi', 'tien_mat', 300000, 'MAU-TN-4-PHI', 'thanh_cong', '2026-11-30 09:00:00', NULL, NULL, NULL),
(10, 5, 'tien_coc', 'chuyen_khoan', 654000, 'MAU-TN-5-COC', 'thanh_cong', '2026-12-03 02:08:43', NULL, NULL, NULL),
(11, 6, 'tien_coc', 'chuyen_khoan', 654000, 'MAU-TN-6-COC', 'thanh_cong', '2026-12-03 02:08:43', NULL, NULL, NULL),
(12, 7, 'tien_coc', 'chuyen_khoan', 654000, 'MAU-TN-7-COC', 'thanh_cong', '2026-12-03 02:08:43', NULL, NULL, NULL),
(13, 8, 'tien_coc', 'momo', 954000, 'TX-1796238695242', 'thanh_cong', '2026-12-03 02:11:35', NULL, NULL, NULL),
(14, 9, 'tien_coc', 'momo', 954000, 'TX-1796239069467', 'thanh_cong', '2026-12-03 02:17:49', NULL, NULL, NULL),
(15, 9, 'tien_con_lai', 'tien_mat', 2226000, 'BAL-9-1796242381231', 'thanh_cong', '2026-12-03 03:13:01', NULL, NULL, NULL),
(16, 10, 'tien_coc', 'momo', 204000, 'TX-1796464293290', 'thanh_cong', '2026-12-05 16:51:33', NULL, NULL, NULL),
(17, 11, 'tien_coc', 'momo', 408000, 'TX-1796845519124', 'thanh_cong', '2026-12-10 02:45:19', NULL, NULL, NULL),
(18, 12, 'tien_coc', 'momo', 408000, 'TX-1797478102685', 'thanh_cong', '2026-12-17 10:28:22', NULL, NULL, NULL),
(19, 13, 'tien_coc', 'momo', 408000, 'TX-1797478637373', 'thanh_cong', '2026-12-17 10:37:17', NULL, NULL, NULL),
(20, 13, 'tien_con_lai', 'tien_mat', 952000, 'BAL-13-1797480052248', 'thanh_cong', '2026-12-17 11:00:52', NULL, NULL, NULL),
(21, 13, 'phu_phi', 'tien_mat', 17600000, 'FEE-13-1797480103719', 'thanh_cong', '2026-12-17 11:01:43', NULL, NULL, NULL),
(22, 13, 'hoan_tien', 'tien_mat', 1360000, 'REF-13-1797480103726', 'thanh_cong', '2026-12-17 11:01:43', NULL, NULL, NULL),
(23, 14, 'tien_coc', 'momo', 408000, 'TX-1797480689581', 'thanh_cong', '2026-12-17 11:11:29', NULL, NULL, NULL),
(24, 15, 'tien_coc', 'momo', 204000, 'TX-1797481297768', 'thanh_cong', '2026-12-17 11:21:37', NULL, NULL, NULL),
(25, 15, 'tien_con_lai', 'tien_mat', 476000, 'BAL-15-1797481560028', 'thanh_cong', '2026-12-17 11:26:00', NULL, NULL, NULL),
(26, 15, 'phu_phi', 'tien_mat', 9936000, 'FEE-15-1797481623312', 'thanh_cong', '2026-12-17 11:27:03', NULL, NULL, NULL),
(27, 15, 'hoan_tien', 'tien_mat', 680000, 'REF-15-1797481623328', 'thanh_cong', '2026-12-17 11:27:03', NULL, NULL, NULL),
(28, 19, 'tien_coc', 'vnpay', 931950, 'TND19T1797619896146', 'thanh_cong', '2026-12-19 01:51:36', NULL, NULL, NULL),
(29, 20, 'tien_coc', 'vnpay', 1356600, 'TND20T1797620451169', 'that_bai', '2026-12-19 02:00:51', NULL, NULL, NULL),
(30, 21, 'tien_coc', 'vnpay', 702000, 'TND21T1797671276538', 'thanh_cong', '2026-12-19 16:07:56', NULL, NULL, NULL),
(31, 23, 'tien_coc', 'vnpay', 359100, 'TND23T1797792082511', 'thanh_cong', '2026-12-21 01:41:22', NULL, NULL, NULL),
(32, 24, 'tien_coc', 'vnpay', 367200, 'TND24T1797792662024', 'cho_xu_ly', '2026-12-21 01:51:02', NULL, NULL, NULL),
(33, 25, 'tien_coc', 'vnpay', 279300, 'TND25T1797792909443', 'thanh_cong', '2026-12-21 01:55:09', NULL, NULL, NULL),
(34, 26, 'tien_coc', 'vnpay', 264600, 'TND26T1797799149416', 'thanh_cong', '2026-12-21 03:39:09', NULL, NULL, NULL),
(35, 26, 'tien_con_lai', 'tien_mat', 617400, 'BAL-26-1797799490006', 'thanh_cong', '2026-12-21 03:44:50', NULL, NULL, NULL),
(36, 27, 'tien_coc', 'vnpay', 621300, 'TND27T1797826018326', 'thanh_cong', '2026-12-21 11:06:58', NULL, NULL, NULL),
(37, 28, 'tien_coc', 'vnpay', 195000, 'TND28T1797840137398', 'thanh_cong', '2026-12-21 15:02:17', NULL, NULL, NULL),
(38, 28, 'tien_con_lai', 'tien_mat', 455000, 'BAL-28-1797844350505', 'thanh_cong', '2026-12-21 16:12:30', NULL, NULL, NULL),
(39, 29, 'tien_coc', 'vnpay', 367200, 'TND29T1798107606548', 'thanh_cong', '2026-12-24 17:20:06', NULL, NULL, NULL),
(40, 30, 'tien_coc', 'vnpay', 367200, 'TND30T1798471649812', 'thanh_cong', '2026-12-28 22:27:29', NULL, NULL, NULL);

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `hang_xe`
--

DROP TABLE IF EXISTS `hang_xe`;
CREATE TABLE IF NOT EXISTS `hang_xe` (
  `ma_hang_xe` smallint UNSIGNED NOT NULL AUTO_INCREMENT,
  `ten_hang_xe` varchar(60) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  PRIMARY KEY (`ma_hang_xe`),
  UNIQUE KEY `ten_hang_xe` (`ten_hang_xe`)
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `hang_xe`
--

INSERT INTO `hang_xe` (`ma_hang_xe`, `ten_hang_xe`) VALUES
(7, 'Ford'),
(4, 'Honda'),
(5, 'Hyundai'),
(6, 'Kia'),
(3, 'Mazda'),
(2, 'Mitsubishi'),
(1, 'Toyota');

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `hoa_don`
--

DROP TABLE IF EXISTS `hoa_don`;
CREATE TABLE IF NOT EXISTS `hoa_don` (
  `ma_hoa_don` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `ma_don` int UNSIGNED NOT NULL,
  `so_hoa_don` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `tong_thanh_toan` decimal(12,0) NOT NULL,
  `ma_nguoi_duyet` int UNSIGNED DEFAULT NULL,
  `trang_thai` enum('ban_nhap','da_duyet','da_huy') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ban_nhap',
  `ngay_lap` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `ngay_duyet` datetime DEFAULT NULL,
  `tep_hoa_don_url` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`ma_hoa_don`),
  UNIQUE KEY `ma_don` (`ma_don`),
  UNIQUE KEY `so_hoa_don` (`so_hoa_don`),
  KEY `fk_hd_quan_ly` (`ma_nguoi_duyet`)
) ENGINE=MyISAM AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `hoa_don`
--

INSERT INTO `hoa_don` (`ma_hoa_don`, `ma_don`, `so_hoa_don`, `tong_thanh_toan`, `ma_nguoi_duyet`, `trang_thai`, `ngay_lap`, `ngay_duyet`, `tep_hoa_don_url`) VALUES
(1, 3, 'MAU-TN-HD-3', 730000, 8, 'da_duyet', '2026-11-16 09:00:00', '2026-11-16 09:00:00', NULL),
(2, 4, NULL, 1330000, NULL, 'ban_nhap', '2026-11-30 09:00:00', NULL, NULL),
(3, 2, 'TN-2', 500000, 8, 'da_duyet', '2026-12-08 15:10:40', '2026-12-08 15:10:40', NULL),
(4, 15, 'TN-15', 9936000, 8, 'da_duyet', '2026-12-18 03:56:59', '2026-12-18 03:56:59', NULL);

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `hop_dong`
--

DROP TABLE IF EXISTS `hop_dong`;
CREATE TABLE IF NOT EXISTS `hop_dong` (
  `booking_id` int UNSIGNED NOT NULL,
  `customer_id` int UNSIGNED NOT NULL,
  `branch_id` int UNSIGNED NOT NULL,
  `accepted_by` varchar(24) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `accepted_at` datetime DEFAULT CURRENT_TIMESTAMP,
  `body` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  PRIMARY KEY (`booking_id`),
  KEY `idx_hop_dong_khach` (`customer_id`),
  KEY `idx_hop_dong_chi_nhanh` (`branch_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `hop_dong`
--

INSERT INTO `hop_dong` (`booking_id`, `customer_id`, `branch_id`, `accepted_by`, `accepted_at`, `body`) VALUES
(18, 15, 1, 'customer', '2026-12-18 16:16:00', 'TN DRIVE  |  HỢP ĐỒNG THUÊ XE #18  ·  Phiên bản 1\nBên cho thuê: TN Drive – TN DRIVE Binh Tan\nBên thuê: Nguyệt Anh · 0827270274\nXe: Toyota Vios · TN-MAU-1-1 · Có tài xế\nNhận: 2026-12-21T16:14  –  Trả: 2026-12-24T16:14\nTiền xe: 2.040.000 ₫  ·  Tài xế: 1.050.000 ₫\nDịch vụ: Không (0 ₫)  ·  Giảm giá: 0 ₫\nTổng: 3.090.000 ₫  ·  Cọc: 927.000 ₫  ·  Thu khi giao xe: 2.163.000 ₫\n\n1. Tiền cọc được trừ vào tổng tiền thuê. Khách chủ động hủy sau khi đặt cọc sẽ mất toàn bộ tiền cọc.\n2. Khách cung cấp giấy tờ hợp lệ để xác minh trước khi nhận xe. Hai bên kiểm tra tình trạng, số km và nhiên liệu khi giao và trả xe.\n3. Khách trả xe đúng hạn. Phí trễ giờ, vượt km, hư hỏng và khoản hoàn nếu có được đối chiếu khi trả xe theo quy định chi nhánh.\n'),
(19, 18, 1, 'customer', '2026-12-19 01:51:36', 'TN DRIVE  |  HỢP ĐỒNG THUÊ XE #19\nBên cho thuê: TN Drive – TN DRIVE Binh Tan\nBên thuê: Nguyễn Văn A · 0333461613\nXe: Mazda CX-5 · TN-MAU-1-3 · Tự lái\nNhận: 2026-12-20T07:00  –  Trả: 2026-12-23T07:00\nTiền xe: 3.270.000 ₫  ·  Tài xế: 0 ₫\nDịch vụ: Không (0 ₫)  ·  Giảm giá: 163.500 ₫\nTổng: 3.106.500 ₫  ·  Cọc: 931.950 ₫  ·  Thu khi giao xe: 2.174.550 ₫\n\nĐiều khoản · Mẫu mặc định\n1. Tiền cọc được trừ vào tổng tiền thuê. Khách chủ động hủy sau khi đặt cọc sẽ mất toàn bộ tiền cọc.\n2. Khách cung cấp giấy tờ hợp lệ để xác minh trước khi nhận xe. Hai bên kiểm tra tình trạng, số km và nhiên liệu khi giao và trả xe.\n3. Khách trả xe đúng hạn. Phí trễ giờ, vượt km, hư hỏng và khoản hoàn nếu có được đối chiếu khi trả xe theo quy định chi nhánh.\n'),
(20, 18, 1, 'customer', '2026-12-19 02:00:51', 'TN DRIVE  |  HỢP ĐỒNG THUÊ XE #20\nBên cho thuê: TN Drive – TN DRIVE Binh Tan\nBên thuê: Nguyễn Văn A · 0333461613\nXe: Toyota Vios · TN-MAU-1-1 · Tự lái\nNhận: 2026-12-22T07:00  –  Trả: 2026-12-29T07:00\nTiền xe: 4.760.000 ₫  ·  Tài xế: 0 ₫\nDịch vụ: Không (0 ₫)  ·  Giảm giá: 238.000 ₫\nTổng: 4.522.000 ₫  ·  Cọc: 1.356.600 ₫  ·  Thu khi giao xe: 3.165.400 ₫\n\nĐiều khoản · Mẫu mặc định\n1. Tiền cọc được trừ vào tổng tiền thuê. Khách chủ động hủy sau khi đặt cọc sẽ mất toàn bộ tiền cọc.\n2. Khách cung cấp giấy tờ hợp lệ để xác minh trước khi nhận xe. Hai bên kiểm tra tình trạng, số km và nhiên liệu khi giao và trả xe.\n3. Khách trả xe đúng hạn. Phí trễ giờ, vượt km, hư hỏng và khoản hoàn nếu có được đối chiếu khi trả xe theo quy định chi nhánh.\n'),
(21, 4, 1, 'customer', '2026-12-19 16:07:56', 'TN DRIVE  |  HỢP ĐỒNG THUÊ XE #21\nBên cho thuê: TN Drive – TN DRIVE Binh Tan\nBên thuê: Nguyễn Thanh Nguyên · 0335534184\nXe: Hyundai Accent · TN-MAU-1-4 · Tự lái\nNhận: 2026-12-20T07:00  –  Trả: 2026-12-24T07:00\nTiền xe: 2.600.000 ₫  ·  Tài xế: 0 ₫\nDịch vụ: Không (0 ₫)  ·  Giảm giá: 260.000 ₫\nTổng: 2.340.000 ₫  ·  Cọc: 702.000 ₫  ·  Thu khi giao xe: 1.638.000 ₫\n\nĐiều khoản · Mẫu mặc định\n1. Tiền cọc được trừ vào tổng tiền thuê. Khách chủ động hủy sau khi đặt cọc sẽ mất toàn bộ tiền cọc.\n2. Khách cung cấp giấy tờ hợp lệ để xác minh trước khi nhận xe. Hai bên kiểm tra tình trạng, số km và nhiên liệu khi giao và trả xe.\n3. Khách trả xe đúng hạn. Phí trễ giờ, vượt km, hư hỏng và khoản hoàn nếu có được đối chiếu khi trả xe theo quy định chi nhánh.\n'),
(23, 15, 2, 'customer', '2026-12-21 01:41:22', 'TN DRIVE  |  HỢP ĐỒNG THUÊ XE #23\nBên cho thuê: TN Drive – TN DRIVE Go Vap\nBên thuê: Nguyệt Anh · 0827270274\nXe: Mitsubishi Xpander · 59G-789.12 · Có tài xế\nNhận: 2026-12-22T07:00  –  Trả: 2026-12-23T07:00\nTiền xe: 980.000 ₫  ·  Tài xế: 350.000 ₫\nDịch vụ: Không (0 ₫)  ·  Giảm giá: 133.000 ₫\nTổng: 1.197.000 ₫  ·  Cọc: 359.100 ₫  ·  Thu khi giao xe: 837.900 ₫\n\nĐiều khoản · Mẫu mặc định\n1. Tiền cọc được trừ vào tổng tiền thuê. Khách chủ động hủy sau khi đặt cọc sẽ mất toàn bộ tiền cọc.\n2. Khách cung cấp giấy tờ hợp lệ để xác minh trước khi nhận xe. Hai bên kiểm tra tình trạng, số km và nhiên liệu khi giao và trả xe.\n3. Khách trả xe đúng hạn. Phí trễ giờ, vượt km, hư hỏng và khoản hoàn nếu có được đối chiếu khi trả xe theo quy định chi nhánh.\n'),
(24, 15, 1, 'customer', '2026-12-21 01:51:02', 'TN DRIVE  |  HỢP ĐỒNG THUÊ XE #24\nBên cho thuê: TN Drive – TN DRIVE Binh Tan\nBên thuê: Nguyệt Anh · 0827270274\nXe: Toyota Vios · TN-MAU-1-1 · Tự lái\nNhận: 2026-12-23T07:00  –  Trả: 2026-12-25T07:00\nTiền xe: 1.360.000 ₫  ·  Tài xế: 0 ₫\nDịch vụ: Không (0 ₫)  ·  Giảm giá: 136.000 ₫\nTổng: 1.224.000 ₫  ·  Cọc: 367.200 ₫  ·  Thu khi giao xe: 856.800 ₫\n\nĐiều khoản · Mẫu mặc định\n1. Tiền cọc được trừ vào tổng tiền thuê. Khách chủ động hủy sau khi đặt cọc sẽ mất toàn bộ tiền cọc.\n2. Khách cung cấp giấy tờ hợp lệ để xác minh trước khi nhận xe. Hai bên kiểm tra tình trạng, số km và nhiên liệu khi giao và trả xe.\n3. Khách trả xe đúng hạn. Phí trễ giờ, vượt km, hư hỏng và khoản hoàn nếu có được đối chiếu khi trả xe theo quy định chi nhánh.\n'),
(25, 15, 2, 'customer', '2026-12-21 01:55:09', 'TN DRIVE  |  HỢP ĐỒNG THUÊ XE #25\nBên cho thuê: TN Drive – TN DRIVE Go Vap\nBên thuê: Nguyệt Anh · 0827270274\nXe: Mitsubishi Xpander · 59G-789.12 · Tự lái\nNhận: 2026-12-30T07:00  –  Trả: 2026-12-31T07:00\nTiền xe: 980.000 ₫  ·  Tài xế: 0 ₫\nDịch vụ: Không (0 ₫)  ·  Giảm giá: 49.000 ₫\nTổng: 931.000 ₫  ·  Cọc: 279.300 ₫  ·  Thu khi giao xe: 651.700 ₫\n\nĐiều khoản · Mẫu mặc định\n1. Tiền cọc được trừ vào tổng tiền thuê. Khách chủ động hủy sau khi đặt cọc sẽ mất toàn bộ tiền cọc.\n2. Khách cung cấp giấy tờ hợp lệ để xác minh trước khi nhận xe. Hai bên kiểm tra tình trạng, số km và nhiên liệu khi giao và trả xe.\n3. Khách trả xe đúng hạn. Phí trễ giờ, vượt km, hư hỏng và khoản hoàn nếu có được đối chiếu khi trả xe theo quy định chi nhánh.\n'),
(26, 15, 2, 'customer', '2026-12-21 03:39:09', 'TN DRIVE  |  HỢP ĐỒNG THUÊ XE #26\nBên cho thuê: TN Drive – TN DRIVE Go Vap\nBên thuê: Nguyệt Anh · 0827270274\nXe: Mitsubishi Xpander · 59G-789.12 · Tự lái\nNhận: 2026-12-21T03:40  –  Trả: 2026-12-21T14:00\nTiền xe: 980.000 ₫  ·  Tài xế: 0 ₫\nDịch vụ: Không (0 ₫)  ·  Giảm giá: 98.000 ₫\nTổng: 882.000 ₫  ·  Cọc: 264.600 ₫  ·  Thu khi giao xe: 617.400 ₫\n\nĐiều khoản · Mẫu mặc định\n1. Tiền cọc được trừ vào tổng tiền thuê. Khách chủ động hủy sau khi đặt cọc sẽ mất toàn bộ tiền cọc.\n2. Khách cung cấp giấy tờ hợp lệ để xác minh trước khi nhận xe. Hai bên kiểm tra tình trạng, số km và nhiên liệu khi giao và trả xe.\n3. Khách trả xe đúng hạn. Phí trễ giờ, vượt km, hư hỏng và khoản hoàn nếu có được đối chiếu khi trả xe theo quy định chi nhánh.\n'),
(27, 15, 1, 'customer', '2026-12-21 11:06:58', 'TN DRIVE  |  HỢP ĐỒNG THUÊ XE #27\nBên cho thuê: TN Drive – TN DRIVE Binh Tan\nBên thuê: Nguyệt Anh · 0827270274\nXe: Mazda CX-5 · TN-MAU-1-3 · Tự lái\nNhận: 2026-12-22T11:06  –  Trả: 2026-12-24T11:06\nTiền xe: 2.180.000 ₫  ·  Tài xế: 0 ₫\nDịch vụ: Không (0 ₫)  ·  Giảm giá: 109.000 ₫\nTổng: 2.071.000 ₫  ·  Cọc: 621.300 ₫  ·  Thu khi giao xe: 1.449.700 ₫\n\nĐiều khoản · Mẫu mặc định\n1. Tiền cọc được trừ vào tổng tiền thuê. Khách chủ động hủy sau khi đặt cọc sẽ mất toàn bộ tiền cọc.\n2. Khách cung cấp giấy tờ hợp lệ để xác minh trước khi nhận xe. Hai bên kiểm tra tình trạng, số km và nhiên liệu khi giao và trả xe.\n3. Khách trả xe đúng hạn. Phí trễ giờ, vượt km, hư hỏng và khoản hoàn nếu có được đối chiếu khi trả xe theo quy định chi nhánh.\n'),
(28, 15, 1, 'customer', '2026-12-21 15:02:17', 'TN DRIVE  |  HỢP ĐỒNG THUÊ XE #28\nBên cho thuê: TN Drive – TN DRIVE Binh Tan\nBên thuê: Nguyệt Anh · 0827270274\nXe: Hyundai Accent · TN-MAU-1-4 · Tự lái\nNhận: 2026-12-21T17:12  –  Trả: 2026-12-22T17:12\nTiền xe: 650.000 ₫  ·  Tài xế: 0 ₫\nDịch vụ: Không (0 ₫)  ·  Giảm giá: 0 ₫\nTổng: 650.000 ₫  ·  Cọc: 195.000 ₫  ·  Thu khi giao xe: 455.000 ₫\n\nĐiều khoản · Mẫu mặc định\n1. Tiền cọc được trừ vào tổng tiền thuê. Khách chủ động hủy sau khi đặt cọc sẽ mất toàn bộ tiền cọc.\n2. Khách cung cấp giấy tờ hợp lệ để xác minh trước khi nhận xe. Hai bên kiểm tra tình trạng, số km và nhiên liệu khi giao và trả xe.\n3. Khách trả xe đúng hạn. Phí trễ giờ, vượt km, hư hỏng và khoản hoàn nếu có được đối chiếu khi trả xe theo quy định chi nhánh.\n'),
(29, 4, 1, 'customer', '2026-12-24 17:20:06', 'TN DRIVE  |  HỢP ĐỒNG THUÊ XE #29\nBên cho thuê: TN Drive – TN DRIVE Binh Tan\nBên thuê: Nguyễn Thanh Nguyên · 0335534184\nXe: Toyota Vios · TN-MAU-1-1 · Tự lái\nNhận: 2026-12-25T07:00  –  Trả: 2026-12-27T07:00\nTiền xe: 1.360.000 ₫  ·  Tài xế: 0 ₫\nDịch vụ: Không (0 ₫)  ·  Giảm giá: 136.000 ₫\nTổng: 1.224.000 ₫  ·  Cọc: 367.200 ₫  ·  Thu khi giao xe: 856.800 ₫\n\nĐiều khoản · Mẫu mặc định\n1. Tiền cọc được trừ vào tổng tiền thuê. Khách chủ động hủy sau khi đặt cọc sẽ mất toàn bộ tiền cọc.\n2. Khách cung cấp giấy tờ hợp lệ để xác minh trước khi nhận xe. Hai bên kiểm tra tình trạng, số km và nhiên liệu khi giao và trả xe.\n3. Khách trả xe đúng hạn. Phí trễ giờ, vượt km, hư hỏng và khoản hoàn nếu có được đối chiếu khi trả xe theo quy định chi nhánh.\n'),
(30, 1, 1, 'customer', '2026-12-28 22:27:29', 'TN DRIVE  |  HỢP ĐỒNG THUÊ XE #30\nBên cho thuê: TN Drive – TN DRIVE Binh Tan\nBên thuê: Nguyen Minh Anh · 0901234567\nXe: Toyota Vios · TN-MAU-1-1 · Tự lái\nNhận: 2026-12-30T08:00  –  Trả: 2026-12-31T15:00\nTiền xe: 1.360.000 ₫  ·  Tài xế: 0 ₫\nDịch vụ: Không (0 ₫)  ·  Giảm giá: 136.000 ₫\nTổng: 1.224.000 ₫  ·  Cọc: 367.200 ₫  ·  Thu khi giao xe: 856.800 ₫\n\nĐiều khoản · Mẫu mặc định\n1. Tiền cọc được trừ vào tổng tiền thuê. Khách chủ động hủy sau khi đặt cọc sẽ mất toàn bộ tiền cọc.\n2. Khách cung cấp giấy tờ hợp lệ để xác minh trước khi nhận xe. Hai bên kiểm tra tình trạng, số km và nhiên liệu khi giao và trả xe.\n3. Khách trả xe đúng hạn. Phí trễ giờ, vượt km, hư hỏng và khoản hoàn nếu có được đối chiếu khi trả xe theo quy định chi nhánh.\n');

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `ho_so_kyc`
--

DROP TABLE IF EXISTS `ho_so_kyc`;
CREATE TABLE IF NOT EXISTS `ho_so_kyc` (
  `ma_tai_khoan` int UNSIGNED NOT NULL,
  `so_cccd` char(12) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `so_gplx` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ngay_het_han_gplx` date DEFAULT NULL,
  `anh_cccd_truoc_url` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `anh_cccd_sau_url` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `anh_gplx_url` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `trang_thai` enum('chua_gui','cho_duyet','da_duyet','tu_choi') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'chua_gui',
  `ma_nguoi_duyet` int UNSIGNED DEFAULT NULL,
  `ly_do_tu_choi` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ngay_duyet` datetime DEFAULT NULL,
  PRIMARY KEY (`ma_tai_khoan`),
  UNIQUE KEY `uq_kyc_cccd` (`so_cccd`),
  UNIQUE KEY `uq_kyc_gplx` (`so_gplx`),
  KEY `fk_kyc_nguoi_duyet` (`ma_nguoi_duyet`)
) ENGINE=MyISAM DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `ho_so_kyc`
--

INSERT INTO `ho_so_kyc` (`ma_tai_khoan`, `so_cccd`, `so_gplx`, `ngay_het_han_gplx`, `anh_cccd_truoc_url`, `anh_cccd_sau_url`, `anh_gplx_url`, `trang_thai`, `ma_nguoi_duyet`, `ly_do_tu_choi`, `ngay_duyet`) VALUES
(4, '079204001234', '790240098765', '2031-12-17', 'https://ik.imagekit.io/tndrive/tndrive/kyc/948d99f6-0725-4392-8d7b-ecb89cada768.jpg', 'https://ik.imagekit.io/tndrive/tndrive/kyc/a19c1c7a-31cb-4b88-b4fe-e320d0bac1b5.jpg', 'https://ik.imagekit.io/tndrive/tndrive/kyc/4b695166-302f-4d30-a439-b2ef8861a43f.jpg', 'da_duyet', 2, NULL, '2026-12-24 17:23:54'),
(1, NULL, NULL, NULL, NULL, NULL, NULL, 'chua_gui', NULL, NULL, NULL),
(3, NULL, NULL, NULL, NULL, NULL, NULL, 'chua_gui', NULL, NULL, NULL),
(10, '080204002428', '790240098769', '2031-12-10', 'https://ik.imagekit.io/tndrive/tndrive/kyc/3f5c99bd-fc84-4c7c-81b3-ef5d142184ce.jpg', 'https://ik.imagekit.io/tndrive/tndrive/kyc/c3ea2f6a-dc99-4b4a-842d-26fafa27af6b.jpg', 'https://ik.imagekit.io/tndrive/tndrive/kyc/871591c1-f290-4245-bab8-d37915b3f8a6.png', 'cho_duyet', 11, NULL, '2026-12-03 02:21:05'),
(15, '079204001239', '790240098761', '2031-12-17', 'https://ik.imagekit.io/tndrive/tndrive/kyc/1ec4d0c0-25d3-4f48-9ea7-6824cecf9350.jpg', 'https://ik.imagekit.io/tndrive/tndrive/kyc/fc9333bb-8fea-4444-92b4-8e418bf33d9f.jpg', 'https://ik.imagekit.io/tndrive/tndrive/kyc/1eb3b251-f965-49f5-b7e7-435286bbd6d1.jpg', 'da_duyet', 11, NULL, '2026-12-17 10:48:25'),
(17, NULL, NULL, NULL, NULL, NULL, NULL, 'chua_gui', NULL, NULL, NULL);

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `lich_bao_duong`
--

DROP TABLE IF EXISTS `lich_bao_duong`;
CREATE TABLE IF NOT EXISTS `lich_bao_duong` (
  `ma_bao_duong` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `ma_xe` int UNSIGNED NOT NULL,
  `bat_dau` datetime NOT NULL,
  `ket_thuc` datetime NOT NULL,
  `ly_do` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `anh_minh_chung_url` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `trang_thai` enum('du_kien','dang_lam','hoan_tat','da_huy') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'du_kien',
  `chi_phi_du_kien` decimal(12,0) NOT NULL DEFAULT '0',
  PRIMARY KEY (`ma_bao_duong`),
  KEY `idx_bd_xe_gio` (`ma_xe`,`bat_dau`,`ket_thuc`)
) ENGINE=MyISAM AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `lich_bao_duong`
--

INSERT INTO `lich_bao_duong` (`ma_bao_duong`, `ma_xe`, `bat_dau`, `ket_thuc`, `ly_do`, `anh_minh_chung_url`, `trang_thai`, `chi_phi_du_kien`) VALUES
(1, 1, '2026-12-04 01:15:00', '2026-12-06 01:15:00', 'aaaa', NULL, 'hoan_tat', 1000000),
(2, 2, '2026-12-04 01:16:00', '2026-12-06 01:16:00', 'thay nhớt', NULL, 'hoan_tat', 1000000),
(3, 6, '2026-12-03 08:00:00', '2026-12-05 08:00:00', '[MAU-TN] Thay dầu, kiểm tra phanh và lốp', NULL, 'hoan_tat', 1800000),
(4, 11, '2026-12-03 08:00:00', '2026-12-05 08:00:00', '[MAU-TN] Thay dầu, kiểm tra phanh và lốp', NULL, 'hoan_tat', 1800000),
(5, 16, '2026-12-03 08:00:00', '2026-12-05 08:00:00', '[MAU-TN] Thay dầu, kiểm tra phanh và lốp', NULL, 'dang_lam', 1800000),
(6, 4, '2026-12-19 04:07:00', '2026-12-21 04:07:00', 'aaa', NULL, 'hoan_tat', 1000000),
(7, 1, '2026-12-18 04:13:42', '2026-12-19 04:13:42', 'aaaa', 'https://ik.imagekit.io/tndrive/tndrive/condition/5f0bc9d6-eeaf-4b03-98a3-9019d47e5c3d.jpg', 'dang_lam', 0);

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `lich_lam_viec`
--

DROP TABLE IF EXISTS `lich_lam_viec`;
CREATE TABLE IF NOT EXISTS `lich_lam_viec` (
  `ma_lich` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `ma_tai_khoan` int UNSIGNED NOT NULL,
  `ma_chi_nhanh` smallint UNSIGNED NOT NULL,
  `bat_dau` datetime NOT NULL,
  `ket_thuc` datetime NOT NULL,
  `noi_dung` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `trang_thai_cong` enum('cho_xac_nhan','da_xac_nhan','vang') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'cho_xac_nhan',
  `gio_vao_thuc_te` datetime DEFAULT NULL,
  `gio_ra_thuc_te` datetime DEFAULT NULL,
  `phut_nghi` smallint UNSIGNED NOT NULL DEFAULT '0',
  `ghi_chu_cong` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ma_nguoi_xac_nhan` int UNSIGNED DEFAULT NULL,
  `thoi_gian_xac_nhan` datetime DEFAULT NULL,
  PRIMARY KEY (`ma_lich`),
  KEY `fk_lich_ns` (`ma_tai_khoan`,`ma_chi_nhanh`),
  KEY `idx_lich_nhan_vien` (`ma_tai_khoan`,`bat_dau`),
  KEY `idx_lich_chi_nhanh` (`ma_chi_nhanh`,`bat_dau`)
) ENGINE=InnoDB AUTO_INCREMENT=21 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `lich_lam_viec`
--

INSERT INTO `lich_lam_viec` (`ma_lich`, `ma_tai_khoan`, `ma_chi_nhanh`, `bat_dau`, `ket_thuc`, `noi_dung`, `trang_thai_cong`, `gio_vao_thuc_te`, `gio_ra_thuc_te`, `phut_nghi`, `ghi_chu_cong`, `ma_nguoi_xac_nhan`, `thoi_gian_xac_nhan`) VALUES
(1, 2, 1, '2026-12-04 08:00:00', '2026-12-04 16:00:00', '[MAU-TN] Trực chi nhánh, hỗ trợ giao nhận xe', 'da_xac_nhan', '2026-12-04 08:00:00', '2026-12-04 16:00:00', 0, '', 8, '2026-12-28 22:29:55'),
(2, 8, 1, '2026-12-04 08:00:00', '2026-12-04 16:00:00', '[MAU-TN] Trực chi nhánh, hỗ trợ giao nhận xe', 'da_xac_nhan', '2026-12-04 08:00:00', '2026-12-04 16:00:00', 0, '', 8, '2026-12-28 22:29:58'),
(3, 2, 1, '2026-12-05 08:00:00', '2026-12-05 16:00:00', '[MAU-TN] Kiểm tra phương tiện và lịch giao xe', 'da_xac_nhan', '2026-12-05 08:00:00', '2026-12-05 16:00:00', 0, '', 8, '2026-12-28 22:30:00'),
(4, 8, 1, '2026-12-05 08:00:00', '2026-12-05 16:00:00', '[MAU-TN] Kiểm tra phương tiện và lịch giao xe', 'da_xac_nhan', '2026-12-05 08:00:00', '2026-12-05 16:00:00', 0, '', 8, '2026-12-21 15:52:13'),
(5, 7, 2, '2026-12-04 08:00:00', '2026-12-04 16:00:00', '[MAU-TN] Trực chi nhánh, hỗ trợ giao nhận xe', 'cho_xac_nhan', NULL, NULL, 0, NULL, NULL, NULL),
(6, 7, 2, '2026-12-05 08:00:00', '2026-12-05 16:00:00', '[MAU-TN] Kiểm tra phương tiện và lịch giao xe', 'cho_xac_nhan', NULL, NULL, 0, NULL, NULL, NULL),
(7, 13, 2, '2026-12-06 08:00:00', '2026-12-06 17:00:00', 'Ca trực', 'cho_xac_nhan', NULL, NULL, 0, NULL, NULL, NULL),
(8, 11, 1, '2026-12-18 08:00:00', '2026-12-18 17:00:00', 'Ca trực', 'da_xac_nhan', '2026-12-18 08:00:00', '2026-12-18 17:00:00', 0, '', 8, '2026-12-21 15:52:06'),
(9, 14, 2, '2026-12-21 03:37:00', '2026-12-21 15:00:00', 'Ca trực', 'cho_xac_nhan', NULL, NULL, 0, NULL, NULL, NULL),
(10, 14, 2, '2026-12-30 07:00:00', '2026-12-30 17:00:00', 'Ca trực', 'cho_xac_nhan', NULL, NULL, 0, NULL, NULL, NULL),
(11, 11, 1, '2026-12-22 11:06:00', '2026-12-22 17:30:00', 'Ca trực', 'cho_xac_nhan', NULL, NULL, 0, NULL, NULL, NULL),
(12, 11, 1, '2026-12-21 15:45:00', '2026-12-21 23:50:00', 'Ca trực', 'da_xac_nhan', '2026-12-21 15:45:00', '2026-12-21 23:50:00', 0, '', 8, '2026-12-28 22:30:04'),
(14, 2, 1, '2026-12-25 07:00:00', '2026-12-25 17:00:00', 'Ca trực', 'cho_xac_nhan', NULL, NULL, 0, NULL, NULL, NULL),
(15, 2, 1, '2026-12-26 07:00:00', '2026-12-26 17:00:00', 'Ca trực', 'cho_xac_nhan', NULL, NULL, 0, NULL, NULL, NULL),
(16, 2, 1, '2026-12-27 07:00:00', '2026-12-27 17:00:00', 'Ca trực', 'cho_xac_nhan', NULL, NULL, 0, NULL, NULL, NULL),
(17, 11, 1, '2026-12-27 07:00:00', '2026-12-27 17:00:00', 'Ca trực', 'cho_xac_nhan', NULL, NULL, 0, NULL, NULL, NULL),
(18, 2, 1, '2026-12-29 08:00:00', '2026-12-29 17:00:00', 'Ca trực', 'cho_xac_nhan', NULL, NULL, 0, NULL, NULL, NULL),
(19, 11, 1, '2026-12-30 08:00:00', '2026-12-30 17:00:00', 'Ca trực', 'cho_xac_nhan', NULL, NULL, 0, NULL, NULL, NULL),
(20, 2, 1, '2026-12-31 08:00:00', '2026-12-31 17:00:00', 'Ca trực', 'cho_xac_nhan', NULL, NULL, 0, NULL, NULL, NULL);

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `loai_xe`
--

DROP TABLE IF EXISTS `loai_xe`;
CREATE TABLE IF NOT EXISTS `loai_xe` (
  `ma_loai_xe` smallint UNSIGNED NOT NULL AUTO_INCREMENT,
  `ten_loai_xe` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  PRIMARY KEY (`ma_loai_xe`),
  UNIQUE KEY `ten_loai_xe` (`ten_loai_xe`)
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `loai_xe`
--

INSERT INTO `loai_xe` (`ma_loai_xe`, `ten_loai_xe`) VALUES
(4, 'Hatchback'),
(3, 'MPV'),
(5, 'Pickup'),
(1, 'Sedan'),
(2, 'SUV');

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `mau_hop_dong`
--

DROP TABLE IF EXISTS `mau_hop_dong`;
CREATE TABLE IF NOT EXISTS `mau_hop_dong` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `branch_id` bigint NOT NULL,
  `created_by` bigint NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `terms` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_template_branch` (`branch_id`,`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `nhan_su_chi_nhanh`
--

DROP TABLE IF EXISTS `nhan_su_chi_nhanh`;
CREATE TABLE IF NOT EXISTS `nhan_su_chi_nhanh` (
  `ma_tai_khoan` int UNSIGNED NOT NULL,
  `ma_chi_nhanh` smallint UNSIGNED NOT NULL,
  `ngay_bat_dau` date NOT NULL,
  `dang_lam_viec` tinyint(1) NOT NULL DEFAULT '1',
  PRIMARY KEY (`ma_tai_khoan`,`ma_chi_nhanh`),
  KEY `idx_ns_chi_nhanh` (`ma_chi_nhanh`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `nhan_su_chi_nhanh`
--

INSERT INTO `nhan_su_chi_nhanh` (`ma_tai_khoan`, `ma_chi_nhanh`, `ngay_bat_dau`, `dang_lam_viec`) VALUES
(2, 1, '2026-11-30', 1),
(7, 2, '2026-12-02', 1),
(8, 1, '2026-12-03', 1),
(11, 1, '2026-12-03', 1),
(12, 2, '2026-12-03', 1),
(13, 2, '2026-12-05', 1),
(14, 2, '2026-12-08', 1);

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `phi_phat_sinh`
--

DROP TABLE IF EXISTS `phi_phat_sinh`;
CREATE TABLE IF NOT EXISTS `phi_phat_sinh` (
  `ma_khoan_phi` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `ma_don` int UNSIGNED NOT NULL,
  `ma_quy_dinh` smallint UNSIGNED DEFAULT NULL,
  `loai` enum('thu_them','hoan_giam') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `loai_phi` enum('tre_gio','hu_hong','nhien_lieu','khac') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'khac',
  `so_tien` decimal(12,0) NOT NULL,
  `ly_do` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `anh_minh_chung_urls` json DEFAULT NULL,
  `trang_thai_thu` enum('chua_thu','da_thu') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'chua_thu',
  `ngay_thu` datetime DEFAULT NULL,
  `ma_quan_ly_duyet` int UNSIGNED DEFAULT NULL,
  `da_duyet` tinyint(1) NOT NULL DEFAULT '0',
  PRIMARY KEY (`ma_khoan_phi`),
  KEY `fk_phi_quy_dinh` (`ma_quy_dinh`),
  KEY `fk_phi_ql` (`ma_quan_ly_duyet`),
  KEY `idx_phi_don` (`ma_don`),
  KEY `idx_phi_loai_thu` (`loai_phi`,`trang_thai_thu`)
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `phi_phat_sinh`
--

INSERT INTO `phi_phat_sinh` (`ma_khoan_phi`, `ma_don`, `ma_quy_dinh`, `loai`, `loai_phi`, `so_tien`, `ly_do`, `anh_minh_chung_urls`, `trang_thai_thu`, `ngay_thu`, `ma_quan_ly_duyet`, `da_duyet`) VALUES
(1, 2, NULL, 'thu_them', 'hu_hong', 500000, 'Phu phi quyet toan khi tra xe', NULL, 'da_thu', '2026-12-01 09:31:30', NULL, 1),
(2, 2, NULL, 'hoan_giam', 'khac', 680000, 'Hoan tien tra xe som', NULL, 'da_thu', '2026-12-01 09:31:30', NULL, 1),
(3, 4, 4, 'thu_them', 'hu_hong', 300000, '[MAU-TN] Bồi thường trầy xước giả lập', NULL, 'da_thu', '2026-11-30 09:00:00', 8, 1),
(4, 13, NULL, 'thu_them', 'khac', 17600000, 'Phu phi quyet toan khi tra xe', NULL, 'da_thu', '2026-12-17 11:01:43', NULL, 1),
(5, 13, NULL, 'hoan_giam', 'khac', 1360000, 'Hoan tien tra xe som', NULL, 'da_thu', '2026-12-17 11:01:43', NULL, 1),
(6, 15, NULL, 'thu_them', 'hu_hong', 9936000, 'Phu phi quyet toan khi tra xe', NULL, 'da_thu', '2026-12-17 11:27:03', NULL, 1),
(7, 15, NULL, 'hoan_giam', 'khac', 680000, 'Hoan tien tra xe som', NULL, 'da_thu', '2026-12-17 11:27:03', NULL, 1);

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `quy_dinh_phi`
--

DROP TABLE IF EXISTS `quy_dinh_phi`;
CREATE TABLE IF NOT EXISTS `quy_dinh_phi` (
  `ma_quy_dinh` smallint UNSIGNED NOT NULL AUTO_INCREMENT,
  `ma_chi_nhanh` smallint UNSIGNED DEFAULT NULL,
  `ten_phi` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `kieu_tinh` enum('co_dinh','nhan_gia_gio','nhan_gia_ngay') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `he_so` decimal(5,2) NOT NULL DEFAULT '1.00',
  `so_tien_co_dinh` decimal(12,0) NOT NULL DEFAULT '0',
  `dang_ap_dung` tinyint(1) NOT NULL DEFAULT '1',
  `nhom_phi` enum('late','km','damage') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'damage',
  `ngay_xoa` datetime DEFAULT NULL,
  PRIMARY KEY (`ma_quy_dinh`),
  KEY `fk_qdp_cn` (`ma_chi_nhanh`)
) ENGINE=InnoDB AUTO_INCREMENT=13 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `quy_dinh_phi`
--

INSERT INTO `quy_dinh_phi` (`ma_quy_dinh`, `ma_chi_nhanh`, `ten_phi`, `kieu_tinh`, `he_so`, `so_tien_co_dinh`, `dang_ap_dung`, `nhom_phi`, `ngay_xoa`) VALUES
(1, 1, 'Trả xe trễ', 'co_dinh', 1.00, 100000, 1, 'late', NULL),
(2, 1, 'Vượt giới hạn kilomet', 'co_dinh', 1.00, 5000, 1, 'km', NULL),
(3, 1, 'Vệ sinh nội thất', 'co_dinh', 1.00, 200000, 1, 'damage', NULL),
(4, 1, 'Trầy xước thân xe', 'co_dinh', 1.00, 300000, 1, 'damage', NULL),
(5, 2, 'Trả xe trễ', 'co_dinh', 1.00, 100000, 1, 'late', NULL),
(6, 2, 'Vượt giới hạn kilomet', 'co_dinh', 1.00, 5000, 1, 'km', NULL),
(7, 2, 'Vệ sinh nội thất', 'co_dinh', 1.00, 200000, 1, 'damage', NULL),
(8, 2, 'Trầy xước thân xe', 'co_dinh', 1.00, 300000, 1, 'damage', NULL),
(9, 3, 'Trả xe trễ (kiểm thử)', 'co_dinh', 1.00, 100000, 1, 'late', NULL),
(10, 3, 'Vượt giới hạn kilomet (kiểm thử)', 'co_dinh', 1.00, 5000, 1, 'km', NULL),
(11, 3, 'Vệ sinh nội thất (kiểm thử)', 'co_dinh', 1.00, 200000, 1, 'damage', NULL),
(12, 3, 'Trầy xước thân xe (kiểm thử)', 'co_dinh', 1.00, 300000, 1, 'damage', NULL);

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `tai_khoan`
--

DROP TABLE IF EXISTS `tai_khoan`;
CREATE TABLE IF NOT EXISTS `tai_khoan` (
  `ma_tai_khoan` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `ho_ten` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `so_dien_thoai` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `email` varchar(120) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `mat_khau_hash` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `mat_khau_tam_ma_hoa` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `vai_tro` enum('khach_hang','nhan_vien','quan_ly','quan_tri') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `la_vang_lai` tinyint(1) NOT NULL DEFAULT '0',
  `can_doi_mat_khau` tinyint(1) NOT NULL DEFAULT '0',
  `trang_thai` enum('hoat_dong','tam_khoa','danh_sach_den') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'hoat_dong',
  `ly_do_khoa` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ma_nguoi_khoa` int UNSIGNED DEFAULT NULL,
  `ngay_khoa` datetime DEFAULT NULL,
  `ngay_tao` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `blacklist_chi_nhanh` json DEFAULT NULL,
  `blacklist_toan_he_thong` json DEFAULT NULL,
  `hang_gplx` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`ma_tai_khoan`),
  UNIQUE KEY `uq_tk_sdt` (`so_dien_thoai`),
  UNIQUE KEY `uq_tk_email` (`email`)
) ENGINE=InnoDB AUTO_INCREMENT=19 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `tai_khoan`
--

INSERT INTO `tai_khoan` (`ma_tai_khoan`, `ho_ten`, `so_dien_thoai`, `email`, `mat_khau_hash`, `mat_khau_tam_ma_hoa`, `vai_tro`, `la_vang_lai`, `can_doi_mat_khau`, `trang_thai`, `ly_do_khoa`, `ma_nguoi_khoa`, `ngay_khoa`, `ngay_tao`, `blacklist_chi_nhanh`, `blacklist_toan_he_thong`, `hang_gplx`) VALUES
(1, 'Nguyen Minh Anh', '0901234567', 'khach@demo.tndrive.vn', '$2a$10$au6P0ocvpRj6zpv2/.jWCeK/b17TMeyIQzEl5OY7w5qtEz5MCn8ny', NULL, 'khach_hang', 0, 0, 'hoat_dong', NULL, NULL, NULL, '2026-11-30 21:20:07', NULL, NULL, NULL),
(2, 'Pham Hoang Nam', '0902222222', 'staff@demo.tndrive.vn', '$2a$10$au6P0ocvpRj6zpv2/.jWCeK/b17TMeyIQzEl5OY7w5qtEz5MCn8ny', NULL, 'nhan_vien', 0, 0, 'hoat_dong', NULL, NULL, NULL, '2026-11-30 21:20:07', NULL, NULL, 'B1'),
(3, 'Nguyễn Thanh Vũ', '0394204003', NULL, '$2a$10$B0ropoAhflv8Q5Kmgt6FUey0K9oIj1i.8.dftXYpDm9qK4ktTZ/Cq', NULL, 'khach_hang', 0, 0, 'hoat_dong', NULL, NULL, NULL, '2026-11-30 22:08:25', NULL, NULL, NULL),
(4, 'Nguyễn Thanh Nguyên', '0335534184', NULL, '$2a$10$.tYLdOJM8FYYApzoZGCP0Oqyspt6isWv4B9HG.c8OjmSPW4EweWz2', NULL, 'khach_hang', 0, 0, 'hoat_dong', NULL, NULL, NULL, '2026-11-30 22:23:25', NULL, NULL, 'B'),
(6, 'TN DRIVE Admin', '0333461614', NULL, '$2a$10$AjkcLwA4iT/iboWn8yu.m.NPUpLMJ8a97s6ZlO3nN4V3zvHeVCtuq', NULL, 'quan_tri', 0, 0, 'hoat_dong', NULL, NULL, NULL, '2026-12-02 23:05:32', NULL, NULL, NULL),
(7, 'Hồ Quốc Thịnh', '0900000001', NULL, '$2a$10$No0/sdNYjbFPFNE8vi9VsuCf0B93pWP5D03OAFZjOnZ/Zf3HV.guO', 'sNY3F8tvKfAo51zHvN7TWEBqoyx05x5qyWcGBswLeg6MEUavit02Bg==', 'quan_ly', 0, 1, 'hoat_dong', NULL, NULL, NULL, '2026-12-02 23:20:55', NULL, NULL, ''),
(8, 'Lê Thị Loan', '0982343242', NULL, '$2a$10$j4tCKNImn.AJRZNPR.XF/uVg7VZn6/wpLYRNBsaXUW3QQVK3sGWDm', NULL, 'quan_ly', 0, 0, 'hoat_dong', NULL, NULL, NULL, '2026-12-03 00:07:17', NULL, NULL, ''),
(10, 'Nguyễn Thị Lệ Quyên', '0827270272', NULL, '$2a$10$Kpgl2Y9ssBBUSCbRoPnd9umtuOphsolKAazKS9prpGYPQwjhO6aHO', NULL, 'khach_hang', 0, 0, 'hoat_dong', NULL, NULL, NULL, '2026-12-03 01:21:13', NULL, NULL, 'B'),
(11, 'Liễu Như Yên', '0967384767', NULL, '$2a$10$FG3YJdXANQFBrjJaezFpY./o2.xVKczkR0W5d4bIruGXSsBhapQaS', NULL, 'nhan_vien', 0, 0, 'hoat_dong', NULL, NULL, NULL, '2026-12-03 02:13:57', NULL, NULL, ''),
(12, 'Diệp Vấn', '0947879845', NULL, '$2a$10$8eUNNvo2pcimGBKXQxyuPOTyZcqh7lwYsOf66j.gcbC8.zQxO0DgO', NULL, 'quan_ly', 0, 0, 'hoat_dong', NULL, NULL, NULL, '2026-12-03 09:10:55', NULL, NULL, ''),
(13, 'Trần Minh Khôi', '0918472639', NULL, '$2a$10$REJPMpyTz0yvHI1i/0F87eOCm1Cpf9uIGlKA40uZiSO0ABPrRfEt2', NULL, 'quan_ly', 0, 0, 'hoat_dong', NULL, NULL, NULL, '2026-12-05 16:39:29', NULL, NULL, ''),
(14, 'Nguyễn Minh Trí', '0918472638', NULL, '$2a$10$NzlXo25eQBVKueWdN1Afj.VdVJk96U3wNcDDv4QAR.ApXDd6/rSYi', NULL, 'nhan_vien', 0, 0, 'hoat_dong', NULL, NULL, NULL, '2026-12-08 15:25:14', NULL, NULL, ''),
(15, 'Nguyệt Anh', '0827270274', NULL, '$2a$10$ak.fUD1eDdId2ZLxBh/Vn.7gESrHm6bY4rydvt54qYvooSvN9DnuO', NULL, 'khach_hang', 0, 0, 'hoat_dong', NULL, NULL, NULL, '2026-12-17 10:28:03', '[]', NULL, 'B'),
(16, 'Thanh Nguyên', '0947879848', NULL, '$2a$10$WMrf/xG5BncxV./7HRzeheB0VeUbTCUdRvhxgwgZR7TxGZ2p0KRo2', NULL, 'khach_hang', 0, 0, 'hoat_dong', NULL, NULL, NULL, '2026-12-17 11:19:01', NULL, NULL, 'B'),
(18, 'Nguyễn Văn A', '0333461613', NULL, '$2a$10$twEK93YQ4aw/pijrsiygUOs/iWNqBgkAQJ701IAXdR0eTSJwxzLw6', NULL, 'khach_hang', 0, 0, 'hoat_dong', NULL, NULL, NULL, '2026-12-19 00:47:27', NULL, NULL, NULL);

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `tai_xe`
--

DROP TABLE IF EXISTS `tai_xe`;
CREATE TABLE IF NOT EXISTS `tai_xe` (
  `ma_tai_xe` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `ma_chi_nhanh` smallint UNSIGNED NOT NULL,
  `ho_ten` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `so_dien_thoai` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `so_gplx` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `hang_gplx` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `ngay_het_han` date NOT NULL,
  `dang_hoat_dong` tinyint(1) NOT NULL DEFAULT '1',
  PRIMARY KEY (`ma_tai_xe`),
  UNIQUE KEY `so_dien_thoai` (`so_dien_thoai`),
  UNIQUE KEY `so_gplx` (`so_gplx`),
  UNIQUE KEY `uq_tx_chi_nhanh` (`ma_tai_xe`,`ma_chi_nhanh`),
  KEY `fk_tx_chi_nhanh` (`ma_chi_nhanh`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `tai_xe`
--

INSERT INTO `tai_xe` (`ma_tai_xe`, `ma_chi_nhanh`, `ho_ten`, `so_dien_thoai`, `so_gplx`, `hang_gplx`, `ngay_het_han`, `dang_hoat_dong`) VALUES
(1, 2, 'Ngyễn Văn B', '0335534183', '790240098765', 'B1', '2031-01-01', 1);

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `voucher`
--

DROP TABLE IF EXISTS `voucher`;
CREATE TABLE IF NOT EXISTS `voucher` (
  `ma_voucher` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `ma_code` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `ma_chi_nhanh` smallint UNSIGNED DEFAULT NULL,
  `kieu_giam` enum('phan_tram','so_tien') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `gia_tri` int UNSIGNED NOT NULL,
  `don_toi_thieu` decimal(12,0) NOT NULL DEFAULT '0',
  `giam_toi_da` decimal(12,0) DEFAULT NULL,
  `so_luot_toi_da` int UNSIGNED DEFAULT NULL,
  `so_luot_da_dung` int UNSIGNED NOT NULL DEFAULT '0',
  `ngay_bat_dau` datetime NOT NULL,
  `ngay_ket_thuc` datetime NOT NULL,
  `dang_ap_dung` tinyint(1) NOT NULL DEFAULT '1',
  PRIMARY KEY (`ma_voucher`),
  UNIQUE KEY `ma_code` (`ma_code`),
  KEY `fk_voucher_cn` (`ma_chi_nhanh`)
) ENGINE=MyISAM AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `voucher`
--

INSERT INTO `voucher` (`ma_voucher`, `ma_code`, `ma_chi_nhanh`, `kieu_giam`, `gia_tri`, `don_toi_thieu`, `giam_toi_da`, `so_luot_toi_da`, `so_luot_da_dung`, `ngay_bat_dau`, `ngay_ket_thuc`, `dang_ap_dung`) VALUES
(1, 'TN2026', NULL, 'phan_tram', 5, 500, NULL, 50, 3, '2026-12-03 01:28:00', '2027-02-06 01:28:00', 1),
(2, 'MAU-TN-GLOBAL10', NULL, 'phan_tram', 10, 500000, 150000, 100, 2, '2026-11-03 00:00:00', '2027-03-03 00:00:00', 1),
(3, 'MAU-TN-CN1', 1, 'so_tien', 50000, 500000, NULL, 50, 0, '2026-11-03 00:00:00', '2027-03-03 00:00:00', 1),
(4, 'MAU-TN-CN2', 2, 'so_tien', 50000, 500000, NULL, 50, 0, '2026-11-03 00:00:00', '2027-03-03 00:00:00', 1),
(5, 'MAU-TN-CN3', 3, 'so_tien', 50000, 500000, NULL, 50, 0, '2026-11-03 00:00:00', '2027-03-03 00:00:00', 1),
(6, 'SALE_T12', NULL, 'phan_tram', 10, 100000, NULL, 50, 0, '2026-12-08 15:30:00', '2026-12-09 15:30:00', 0),
(7, 'TN333', 1, 'phan_tram', 10, 300000, NULL, 50, 3, '2026-12-17 11:32:00', '2027-01-16 11:32:00', 1);

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `xe`
--

DROP TABLE IF EXISTS `xe`;
CREATE TABLE IF NOT EXISTS `xe` (
  `ma_xe` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `bien_so` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `ma_chi_nhanh` smallint UNSIGNED NOT NULL,
  `ma_loai_xe` smallint UNSIGNED NOT NULL,
  `ma_hang_xe` smallint UNSIGNED NOT NULL,
  `dong_xe` varchar(60) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `so_cho` tinyint UNSIGNED NOT NULL,
  `nam_san_xuat` smallint UNSIGNED DEFAULT NULL,
  `mau_sac` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `gia_theo_ngay` decimal(12,0) NOT NULL,
  `gia_theo_gio` decimal(12,0) NOT NULL,
  `so_km` int UNSIGNED NOT NULL DEFAULT '0',
  `nhien_lieu_phan_tram` tinyint UNSIGNED NOT NULL DEFAULT '100',
  `trang_thai` enum('san_sang','dang_thue','can_ve_sinh','bao_duong','ngung_hoat_dong') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'san_sang',
  `anh_dai_dien_url` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `anh_xe_urls` json DEFAULT NULL COMMENT 'Mang URL anh xe tren ImageKit',
  PRIMARY KEY (`ma_xe`),
  UNIQUE KEY `bien_so` (`bien_so`),
  KEY `fk_xe_loai` (`ma_loai_xe`),
  KEY `fk_xe_hang` (`ma_hang_xe`),
  KEY `idx_xe_tim_kiem` (`ma_chi_nhanh`,`ma_loai_xe`,`trang_thai`)
) ENGINE=InnoDB AUTO_INCREMENT=19 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `xe`
--

INSERT INTO `xe` (`ma_xe`, `bien_so`, `ma_chi_nhanh`, `ma_loai_xe`, `ma_hang_xe`, `dong_xe`, `so_cho`, `nam_san_xuat`, `mau_sac`, `gia_theo_ngay`, `gia_theo_gio`, `so_km`, `nhien_lieu_phan_tram`, `trang_thai`, `anh_dai_dien_url`, `anh_xe_urls`) VALUES
(1, '59A-123.45', 1, 1, 1, 'Toyota Vios', 5, NULL, NULL, 680000, 100000, 30000, 60, 'bao_duong', 'https://ik.imagekit.io/tndrive/tndrive/vehicle/200d8c3f-8f9a-4bcc-ae4c-b1cd20a681d3.jpg', NULL),
(2, '59G-789.12', 2, 3, 2, 'Mitsubishi Xpander', 7, NULL, NULL, 980000, 140000, 8000, 90, 'dang_thue', 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=1100&q=85', NULL),
(3, 'TN-MAU-1-1', 1, 1, 1, 'Toyota Vios', 5, 2023, 'Trắng', 680000, 97000, 22500, 80, 'san_sang', 'https://ik.imagekit.io/tndrive/tndrive/vehicle/b33317fb-dcf0-4802-b10c-ba6f0aa2f9cd.jpg', NULL),
(4, 'TN-MAU-1-2', 1, 3, 2, 'Mitsubishi Xpander', 7, 2023, 'Trắng', 980000, 140000, 18400, 80, 'can_ve_sinh', 'https://ik.imagekit.io/tndrive/tndrive/vehicle/7ed3247d-f5d8-45f1-90ef-e4c07c00ec60.jpg', NULL),
(5, 'TN-MAU-1-3', 1, 2, 3, 'Mazda CX-5', 5, 2023, 'Trắng', 1090000, 156000, 17600, 80, 'san_sang', 'https://ik.imagekit.io/tndrive/tndrive/vehicle/731051d8-d86f-4e35-9607-141c7736a5f6.jpg', NULL),
(6, 'TN-MAU-1-4', 1, 1, 5, 'Hyundai Accent', 5, 2023, 'Trắng', 650000, 93000, 41000, 80, 'dang_thue', 'https://ik.imagekit.io/tndrive/tndrive/vehicle/5ab56547-14b3-415c-ab56-9ce88ce2dec5.jpg', NULL),
(7, 'TN-MAU-1-5', 1, 3, 6, 'Kia Carnival', 7, 2023, 'Trắng', 1590000, 227000, 31000, 80, 'dang_thue', NULL, NULL),
(8, 'TN-MAU-2-1', 2, 1, 1, 'Toyota Vios', 5, 2023, 'Trắng', 680000, 97000, 22500, 80, 'san_sang', 'https://ik.imagekit.io/tndrive/tndrive/vehicle/cd3e4b77-5659-4376-bf8b-60f568fe1e1c.jpg', NULL),
(9, 'TN-MAU-2-2', 2, 3, 2, 'Mitsubishi Xpander', 7, 2023, 'Trắng', 980000, 140000, 18400, 80, 'san_sang', 'https://ik.imagekit.io/tndrive/tndrive/vehicle/daa68572-2cdc-49d7-8e57-ade40fd9f831.jpg', NULL),
(10, 'TN-MAU-2-3', 2, 2, 3, 'Mazda CX-5', 5, 2023, 'Trắng', 1090000, 156000, 17600, 80, 'san_sang', NULL, NULL),
(11, 'TN-MAU-2-4', 2, 1, 5, 'Hyundai Accent', 5, 2023, 'Trắng', 650000, 93000, 41000, 80, 'can_ve_sinh', NULL, NULL),
(12, 'TN-MAU-2-5', 2, 3, 6, 'Kia Carnival', 7, 2023, 'Trắng', 1590000, 227000, 31000, 80, 'san_sang', NULL, NULL),
(13, 'TN-MAU-3-1', 3, 1, 1, 'Toyota Vios', 5, 2023, 'Trắng', 680000, 97000, 22500, 80, 'san_sang', NULL, NULL),
(14, 'TN-MAU-3-2', 3, 3, 2, 'Mitsubishi Xpander', 7, 2023, 'Trắng', 980000, 140000, 18400, 80, 'san_sang', NULL, NULL),
(15, 'TN-MAU-3-3', 3, 2, 3, 'Mazda CX-5', 5, 2023, 'Trắng', 1090000, 156000, 17600, 80, 'san_sang', NULL, NULL),
(16, 'TN-MAU-3-4', 3, 1, 5, 'Hyundai Accent', 5, 2023, 'Trắng', 650000, 93000, 41000, 80, 'bao_duong', NULL, NULL),
(17, 'TN-MAU-3-5', 3, 3, 6, 'Kia Carnival', 7, 2023, 'Trắng', 1590000, 227000, 31000, 80, 'san_sang', NULL, NULL),
(18, '62AG-05270', 1, 3, 7, '2016', 5, NULL, NULL, 700000, 100000, 0, 100, 'san_sang', 'https://ik.imagekit.io/tndrive/tndrive/vehicle/433c81b8-689b-4800-9249-faa8db16f3c2.jpg', NULL);

--
-- Ràng buộc đối với các bảng kết xuất
--

--
-- Ràng buộc cho bảng `don_thue`
--
ALTER TABLE `don_thue`
  ADD CONSTRAINT `fk_don_nv_thu` FOREIGN KEY (`ma_nhan_vien_thu`,`ma_chi_nhanh`) REFERENCES `nhan_su_chi_nhanh` (`ma_tai_khoan`, `ma_chi_nhanh`);

--
-- Ràng buộc cho bảng `nhan_su_chi_nhanh`
--
ALTER TABLE `nhan_su_chi_nhanh`
  ADD CONSTRAINT `fk_ns_cn` FOREIGN KEY (`ma_chi_nhanh`) REFERENCES `chi_nhanh` (`ma_chi_nhanh`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT `fk_ns_tk` FOREIGN KEY (`ma_tai_khoan`) REFERENCES `tai_khoan` (`ma_tai_khoan`) ON DELETE RESTRICT ON UPDATE RESTRICT;

--
-- Ràng buộc cho bảng `tai_xe`
--
ALTER TABLE `tai_xe`
  ADD CONSTRAINT `fk_tx_chi_nhanh` FOREIGN KEY (`ma_chi_nhanh`) REFERENCES `chi_nhanh` (`ma_chi_nhanh`);
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
