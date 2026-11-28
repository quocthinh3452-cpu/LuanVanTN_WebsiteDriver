-- =====================================================================
-- TN DRIVE | CSDL HOAN CHINH (21 BANG) | v3.5 | MySQL 8.0.16+
-- Ten bang/cot: tieng Viet khong dau. InnoDB - utf8mb4.
-- Hinh anh va tai lieu nam tren ImageKit: DB chi giu URL tham chieu.
-- xe.anh_xe_urls (JSON) - nhieu anh xe; xe.anh_dai_dien_url - anh chinh.
-- bien_ban_giao_nhan.anh_hien_trang_urls - anh luc giao/nhan.
-- phi_phat_sinh.anh_minh_chung_urls - anh vi pham/phat nguoi.
-- ho_so_kyc, danh_gia, banner va don_thue: URL tu ImageKit.
-- Khong co bang anh rieng. Khong luu toa do ban do.
-- Gia tri tien: DECIMAL(12,0), tinh theo VND.
-- V3.5: don_thue hoan_thanh ngay sau Check-out; hau kiem phat nguoi doc lap.
-- Khoan phat da xac minh moi duoc ghi vao phi_phat_sinh. Van giu 21 bang.
-- Import tao CSDL moi tn_drive_gon_v3, khong xoa du lieu CSDL cu.
-- Moi URL anh duoc upload tu ImageKit qua backend, MySQL chi luu duong dan.
-- =====================================================================

CREATE DATABASE IF NOT EXISTS tn_drive_gon_v3
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE tn_drive_gon_v3;

-- 01. Mot bang tai khoan dung chung cho 4 vai tro; khong tach khach hang, nhan vien.
CREATE TABLE tai_khoan (
  ma_tai_khoan INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ho_ten VARCHAR(100) NOT NULL,
  so_dien_thoai VARCHAR(15) NOT NULL,
  email VARCHAR(120) NULL,
  mat_khau_hash VARCHAR(255) NOT NULL,
  vai_tro ENUM('khach_hang','nhan_vien','quan_ly','quan_tri') NOT NULL,
  la_vang_lai BOOLEAN NOT NULL DEFAULT FALSE,
  can_doi_mat_khau BOOLEAN NOT NULL DEFAULT FALSE,
  trang_thai ENUM('hoat_dong','tam_khoa','danh_sach_den') NOT NULL DEFAULT 'hoat_dong',
  ly_do_khoa VARCHAR(255) NULL,
  ngay_tao DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_tk_sdt (so_dien_thoai),
  UNIQUE KEY uq_tk_email (email)
) ENGINE=InnoDB;

-- 02. Dia chi + link Google Maps; khong can toa do.
CREATE TABLE chi_nhanh (
  ma_chi_nhanh SMALLINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ten_chi_nhanh VARCHAR(100) NOT NULL,
  dia_chi VARCHAR(255) NOT NULL,
  so_dien_thoai VARCHAR(15) NOT NULL,
  lien_ket_google_maps VARCHAR(500) NULL,
  trang_thai ENUM('hoat_dong','tam_ngung') NOT NULL DEFAULT 'hoat_dong'
) ENGINE=InnoDB;

-- 03. Quan he N-N cho nhan vien va quan ly thuoc mot/nhieu chi nhanh.
-- Khong xoa phan cong da co giao dich: doi dang_lam_viec = 0.
CREATE TABLE nhan_su_chi_nhanh (
  ma_tai_khoan INT UNSIGNED NOT NULL,
  ma_chi_nhanh SMALLINT UNSIGNED NOT NULL,
  ngay_bat_dau DATE NOT NULL,
  dang_lam_viec BOOLEAN NOT NULL DEFAULT TRUE,
  PRIMARY KEY (ma_tai_khoan, ma_chi_nhanh),
  KEY idx_ns_chi_nhanh (ma_chi_nhanh),
  CONSTRAINT fk_ns_tk FOREIGN KEY (ma_tai_khoan)
    REFERENCES tai_khoan(ma_tai_khoan) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_ns_cn FOREIGN KEY (ma_chi_nhanh)
    REFERENCES chi_nhanh(ma_chi_nhanh) ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB;

-- 04. Lich ca + noi dung nhiem vu; khong tach bang ca/phan ca/nhiem vu.
CREATE TABLE lich_lam_viec (
  ma_lich INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ma_tai_khoan INT UNSIGNED NOT NULL,
  ma_chi_nhanh SMALLINT UNSIGNED NOT NULL,
  bat_dau DATETIME NOT NULL,
  ket_thuc DATETIME NOT NULL,
  noi_dung VARCHAR(255) NULL,
  CONSTRAINT fk_lich_ns FOREIGN KEY (ma_tai_khoan, ma_chi_nhanh)
    REFERENCES nhan_su_chi_nhanh(ma_tai_khoan, ma_chi_nhanh)
    ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT ck_lich_gio CHECK (ket_thuc > bat_dau),
  KEY idx_lich_nhan_vien (ma_tai_khoan, bat_dau),
  KEY idx_lich_chi_nhanh (ma_chi_nhanh, bat_dau)
) ENGINE=InnoDB;

-- 05. Mot bo ho so KYC hien hanh/khach; duyet, tu choi tai day.
-- Anh la URL ImageKit, khong phai file BLOB.
CREATE TABLE ho_so_kyc (
  ma_tai_khoan INT UNSIGNED PRIMARY KEY,
  so_cccd CHAR(12) NULL,
  so_gplx VARCHAR(20) NULL,
  ngay_het_han_gplx DATE NULL,
  anh_cccd_truoc_url VARCHAR(500) NULL,
  anh_cccd_sau_url VARCHAR(500) NULL,
  anh_gplx_url VARCHAR(500) NULL,
  trang_thai ENUM('chua_gui','cho_duyet','da_duyet','tu_choi') NOT NULL DEFAULT 'chua_gui',
  ma_nguoi_duyet INT UNSIGNED NULL,
  ly_do_tu_choi VARCHAR(255) NULL,
  ngay_duyet DATETIME NULL,
  UNIQUE KEY uq_kyc_cccd (so_cccd),
  UNIQUE KEY uq_kyc_gplx (so_gplx),
  CONSTRAINT fk_kyc_khach FOREIGN KEY (ma_tai_khoan)
    REFERENCES tai_khoan(ma_tai_khoan) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_kyc_nguoi_duyet FOREIGN KEY (ma_nguoi_duyet)
    REFERENCES tai_khoan(ma_tai_khoan) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT ck_kyc_cccd CHECK (so_cccd IS NULL OR so_cccd REGEXP '^[0-9]{12}$')
) ENGINE=InnoDB;

-- 06. Nhom/loai xe (4 cho, 7 cho, SUV...)
CREATE TABLE loai_xe (
  ma_loai_xe SMALLINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ten_loai_xe VARCHAR(50) NOT NULL UNIQUE
) ENGINE=InnoDB;

-- 07. Hang xe doc lap de Admin quan ly danh muc.
CREATE TABLE hang_xe (
  ma_hang_xe SMALLINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ten_hang_xe VARCHAR(60) NOT NULL UNIQUE
) ENGINE=InnoDB;

-- 08. Xe vat ly; dong_xe la ten mau xe (Vios, Xpander...), khong can bang dong_xe.
CREATE TABLE xe (
  ma_xe INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  bien_so VARCHAR(15) NOT NULL UNIQUE,
  ma_chi_nhanh SMALLINT UNSIGNED NOT NULL,
  ma_loai_xe SMALLINT UNSIGNED NOT NULL,
  ma_hang_xe SMALLINT UNSIGNED NOT NULL,
  dong_xe VARCHAR(60) NOT NULL,
  so_cho TINYINT UNSIGNED NOT NULL,
  nam_san_xuat SMALLINT UNSIGNED NULL,
  mau_sac VARCHAR(30) NULL,
  gia_theo_ngay DECIMAL(12,0) NOT NULL,
  gia_theo_gio DECIMAL(12,0) NOT NULL,
  so_km INT UNSIGNED NOT NULL DEFAULT 0,
  nhien_lieu_phan_tram TINYINT UNSIGNED NOT NULL DEFAULT 100,
  trang_thai ENUM('san_sang','dang_thue','can_ve_sinh','bao_duong','ngung_hoat_dong')
    NOT NULL DEFAULT 'san_sang',
  anh_dai_dien_url VARCHAR(500) NULL,
  anh_xe_urls JSON NULL COMMENT 'Mang URL anh xe tren ImageKit',
  CONSTRAINT fk_xe_chi_nhanh FOREIGN KEY (ma_chi_nhanh)
    REFERENCES chi_nhanh(ma_chi_nhanh) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_xe_loai FOREIGN KEY (ma_loai_xe)
    REFERENCES loai_xe(ma_loai_xe) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_xe_hang FOREIGN KEY (ma_hang_xe)
    REFERENCES hang_xe(ma_hang_xe) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT ck_xe_cho CHECK (so_cho BETWEEN 2 AND 60),
  CONSTRAINT ck_xe_nhien_lieu CHECK (nhien_lieu_phan_tram <= 100),
  CONSTRAINT ck_xe_gia CHECK (gia_theo_ngay > 0 AND gia_theo_gio > 0),
  CONSTRAINT ck_xe_anh CHECK (anh_xe_urls IS NULL OR JSON_TYPE(anh_xe_urls) = 'ARRAY'),
  KEY idx_xe_tim_kiem (ma_chi_nhanh, ma_loai_xe, trang_thai)
) ENGINE=InnoDB;

-- 09. Lich bao duong khoa khung thoi gian thue xe.
CREATE TABLE lich_bao_duong (
  ma_bao_duong INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ma_xe INT UNSIGNED NOT NULL,
  bat_dau DATETIME NOT NULL,
  ket_thuc DATETIME NOT NULL,
  ly_do VARCHAR(255) NOT NULL,
  trang_thai ENUM('du_kien','dang_lam','hoan_tat','da_huy') NOT NULL DEFAULT 'du_kien',
  CONSTRAINT fk_bd_xe FOREIGN KEY (ma_xe)
    REFERENCES xe(ma_xe) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT ck_bd_thoi_gian CHECK (ket_thuc > bat_dau),
  KEY idx_bd_xe_gio (ma_xe, bat_dau, ket_thuc)
) ENGINE=InnoDB;

-- 10. Dich vu them: ghe tre em, bao hiem... Lai xe duoc quan ly trong don_thue.
CREATE TABLE dich_vu (
  ma_dich_vu SMALLINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ten_dich_vu VARCHAR(80) NOT NULL UNIQUE,
  don_vi ENUM('lan','ngay','gio') NOT NULL DEFAULT 'lan',
  don_gia DECIMAL(12,0) NOT NULL,
  dang_ap_dung BOOLEAN NOT NULL DEFAULT TRUE,
  CONSTRAINT ck_dv_gia CHECK (don_gia >= 0)
) ENGINE=InnoDB;

-- 11. ma_chi_nhanh = NULL: voucher toan he thong; khac NULL: chi nhanh.
CREATE TABLE voucher (
  ma_voucher INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ma_code VARCHAR(30) NOT NULL UNIQUE,
  ma_chi_nhanh SMALLINT UNSIGNED NULL,
  kieu_giam ENUM('phan_tram','so_tien') NOT NULL,
  gia_tri INT UNSIGNED NOT NULL,
  don_toi_thieu DECIMAL(12,0) NOT NULL DEFAULT 0,
  giam_toi_da DECIMAL(12,0) NULL,
  so_luot_toi_da INT UNSIGNED NULL,
  so_luot_da_dung INT UNSIGNED NOT NULL DEFAULT 0,
  ngay_bat_dau DATETIME NOT NULL,
  ngay_ket_thuc DATETIME NOT NULL,
  dang_ap_dung BOOLEAN NOT NULL DEFAULT TRUE,
  CONSTRAINT fk_voucher_cn FOREIGN KEY (ma_chi_nhanh)
    REFERENCES chi_nhanh(ma_chi_nhanh) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT ck_vc_gia_tri CHECK ((kieu_giam = 'phan_tram' AND gia_tri BETWEEN 1 AND 100)
                              OR (kieu_giam = 'so_tien' AND gia_tri > 0)),
  CONSTRAINT ck_vc_thoi_gian CHECK (ngay_ket_thuc > ngay_bat_dau),
  CONSTRAINT ck_vc_so_luot CHECK (so_luot_toi_da IS NULL OR so_luot_da_dung <= so_luot_toi_da)
) ENGINE=InnoDB;

-- 12. Don thue kiem luon giu cho, trang thai, tai xe va hop dong dien tu.
-- Gia tien la ban ghi gia tai thoi diem dat, khong thay doi khi bang gia xe doi.
CREATE TABLE don_thue (
  ma_don INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ma_khach_hang INT UNSIGNED NOT NULL,
  ma_xe INT UNSIGNED NOT NULL,
  ma_chi_nhanh SMALLINT UNSIGNED NOT NULL,
  ma_voucher INT UNSIGNED NULL,
  ma_tai_xe INT UNSIGNED NULL,
  hinh_thuc ENUM('tu_lai','co_tai_xe') NOT NULL DEFAULT 'tu_lai',
  ngay_nhan DATETIME NOT NULL,
  ngay_tra DATETIME NOT NULL,
  gio_giu_cho_den DATETIME NULL,
  tien_thue_xe DECIMAL(12,0) NOT NULL,
  tien_tai_xe DECIMAL(12,0) NOT NULL DEFAULT 0,
  tien_dich_vu DECIMAL(12,0) NOT NULL DEFAULT 0,
  tien_giam_gia DECIMAL(12,0) NOT NULL DEFAULT 0,
  tong_tien DECIMAL(12,0) NOT NULL,
  tien_coc DECIMAL(12,0) NOT NULL,
  hop_dong_url VARCHAR(500) NULL,
  trang_thai ENUM('cho_coc','da_coc','da_xac_nhan','dang_thue',
                 'hoan_thanh','da_huy')
    NOT NULL DEFAULT 'cho_coc',
  -- Khong dung trang_thai don_thue de cho phat nguoi nua.
  trang_thai_ra_soat_phat_nguoi ENUM('chua_ra_soat','dang_theo_doi',
      'phat_hien_vi_pham','da_xu_ly','ket_thuc_theo_doi') NOT NULL DEFAULT 'chua_ra_soat',
  ngay_bat_dau_ra_soat DATETIME NULL,
  ngay_ket_thuc_ra_soat DATETIME NULL,
  ma_quan_ly_ra_soat INT UNSIGNED NULL,
  ghi_chu_hau_kiem VARCHAR(500) NULL,
  ngay_dat DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_don_ql_hau_kiem FOREIGN KEY (ma_quan_ly_ra_soat)
    REFERENCES tai_khoan(ma_tai_khoan) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_don_khach FOREIGN KEY (ma_khach_hang)
    REFERENCES tai_khoan(ma_tai_khoan) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_don_xe FOREIGN KEY (ma_xe)
    REFERENCES xe(ma_xe) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_don_cn FOREIGN KEY (ma_chi_nhanh)
    REFERENCES chi_nhanh(ma_chi_nhanh) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_don_voucher FOREIGN KEY (ma_voucher)
    REFERENCES voucher(ma_voucher) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_don_tai_xe_chi_nhanh FOREIGN KEY (ma_tai_xe, ma_chi_nhanh)
    REFERENCES nhan_su_chi_nhanh(ma_tai_khoan, ma_chi_nhanh)
    ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT ck_don_lich CHECK (ngay_tra > ngay_nhan),
  CONSTRAINT ck_don_tien CHECK (tien_thue_xe >= 0 AND tien_tai_xe >= 0
      AND tien_dich_vu >= 0 AND tien_giam_gia >= 0 AND tong_tien >= 0
      AND tien_coc >= 0 AND tien_coc <= tong_tien),
  CONSTRAINT ck_don_tinh_tien CHECK (tong_tien = tien_thue_xe + tien_tai_xe
                                       + tien_dich_vu - tien_giam_gia),
  CONSTRAINT ck_don_lai_xe CHECK (hinh_thuc = 'co_tai_xe' OR ma_tai_xe IS NULL),
  KEY idx_don_tim_trung_lich (ma_xe, trang_thai, ngay_nhan, ngay_tra),
  KEY idx_don_khach_ngay (ma_khach_hang, ngay_dat),
  KEY idx_don_giu_cho (trang_thai, gio_giu_cho_den),
  KEY idx_don_hau_kiem (ma_chi_nhanh, trang_thai_ra_soat_phat_nguoi),
  KEY idx_don_chi_nhanh (ma_chi_nhanh, ngay_dat)
) ENGINE=InnoDB;

-- 13. Mot don chon nhieu dich vu; luu don gia tai thoi diem dat.
CREATE TABLE chi_tiet_dich_vu (
  ma_don INT UNSIGNED NOT NULL,
  ma_dich_vu SMALLINT UNSIGNED NOT NULL,
  so_luong SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  don_gia DECIMAL(12,0) NOT NULL,
  PRIMARY KEY (ma_don, ma_dich_vu),
  CONSTRAINT fk_ctdv_don FOREIGN KEY (ma_don)
    REFERENCES don_thue(ma_don) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_ctdv_dv FOREIGN KEY (ma_dich_vu)
    REFERENCES dich_vu(ma_dich_vu) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT ck_ctdv CHECK (so_luong > 0 AND don_gia >= 0)
) ENGINE=InnoDB;

-- 14. Luu moi giao dich coc, con lai, phu thu, hoan tien; khong gop chung 1 cot.
CREATE TABLE giao_dich (
  ma_giao_dich INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ma_don INT UNSIGNED NOT NULL,
  loai_giao_dich ENUM('tien_coc','tien_con_lai','phu_phi','hoan_tien') NOT NULL,
  phuong_thuc ENUM('momo','vnpay','tien_mat','chuyen_khoan') NOT NULL,
  so_tien DECIMAL(12,0) NOT NULL,
  ma_giao_dich_cong VARCHAR(100) NULL,
  trang_thai ENUM('cho_xu_ly','thanh_cong','that_bai') NOT NULL DEFAULT 'cho_xu_ly',
  ngay_giao_dich DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_gd_don FOREIGN KEY (ma_don)
    REFERENCES don_thue(ma_don) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT ck_gd_tien CHECK (so_tien > 0),
  UNIQUE KEY uq_gd_cong (phuong_thuc, ma_giao_dich_cong),
  KEY idx_gd_don (ma_don, trang_thai)
) ENGINE=InnoDB;

-- 15. Gop bien ban ban giao va bien ban thu hoi bang cot loai_bien_ban.
-- anh_hien_trang_urls: mang JSON cac URL ImageKit, khong co bang anh.
CREATE TABLE bien_ban_giao_nhan (
  ma_bien_ban INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ma_don INT UNSIGNED NOT NULL,
  loai_bien_ban ENUM('giao','nhan') NOT NULL,
  ma_nhan_vien INT UNSIGNED NOT NULL,
  thoi_gian DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  so_km INT UNSIGNED NOT NULL,
  nhien_lieu_phan_tram TINYINT UNSIGNED NOT NULL,
  tinh_trang_xe VARCHAR(255) NULL,
  anh_hien_trang_urls JSON NULL,
  da_xac_nhan BOOLEAN NOT NULL DEFAULT FALSE,
  CONSTRAINT fk_bb_don FOREIGN KEY (ma_don)
    REFERENCES don_thue(ma_don) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_bb_nv FOREIGN KEY (ma_nhan_vien)
    REFERENCES tai_khoan(ma_tai_khoan) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT ck_bb_nhien_lieu CHECK (nhien_lieu_phan_tram <= 100),
  CONSTRAINT ck_bb_anh CHECK (anh_hien_trang_urls IS NULL OR JSON_TYPE(anh_hien_trang_urls) = 'ARRAY'),
  UNIQUE KEY uq_bb_don_loai (ma_don, loai_bien_ban)
) ENGINE=InnoDB;

-- 16. Bang gia phat tre/boi thuong, toan he thong hoac tung chi nhanh.
CREATE TABLE quy_dinh_phi (
  ma_quy_dinh SMALLINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ma_chi_nhanh SMALLINT UNSIGNED NULL,
  ten_phi VARCHAR(100) NOT NULL,
  kieu_tinh ENUM('co_dinh','nhan_gia_gio','nhan_gia_ngay') NOT NULL,
  he_so DECIMAL(5,2) NOT NULL DEFAULT 1,
  so_tien_co_dinh DECIMAL(12,0) NOT NULL DEFAULT 0,
  dang_ap_dung BOOLEAN NOT NULL DEFAULT TRUE,
  CONSTRAINT fk_qdp_cn FOREIGN KEY (ma_chi_nhanh)
    REFERENCES chi_nhanh(ma_chi_nhanh) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT ck_qdp CHECK (he_so >= 0 AND so_tien_co_dinh >= 0)
) ENGINE=InnoDB;

-- 17. Gop phu phi, hu hong, phat nguoi, hoan tien som vao mot bang cac khoan phat sinh.
-- loai: thu_them/hoan_giam; loai_phi: nhom phat sinh (phat nguoi, hu hong...).
CREATE TABLE phi_phat_sinh (
  ma_khoan_phi INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ma_don INT UNSIGNED NOT NULL,
  ma_quy_dinh SMALLINT UNSIGNED NULL,
  loai ENUM('thu_them','hoan_giam') NOT NULL,
  loai_phi ENUM('tre_gio','hu_hong','nhien_lieu','phat_nguoi','khac')
    NOT NULL DEFAULT 'khac',
  so_tien DECIMAL(12,0) NOT NULL,
  ly_do VARCHAR(255) NOT NULL,
  anh_minh_chung_urls JSON NULL,
  -- Chi bat buoc doi voi phi loai phat_nguoi da duoc xac minh.
  ma_thong_bao_phat VARCHAR(100) NULL UNIQUE,
  thoi_gian_vi_pham DATETIME NULL,
  trang_thai_thu ENUM('chua_thu','da_thu') NOT NULL DEFAULT 'chua_thu',
  ngay_thu DATETIME NULL,
  ma_quan_ly_duyet INT UNSIGNED NULL,
  da_duyet BOOLEAN NOT NULL DEFAULT FALSE,
  CONSTRAINT fk_phi_don FOREIGN KEY (ma_don)
    REFERENCES don_thue(ma_don) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_phi_quy_dinh FOREIGN KEY (ma_quy_dinh)
    REFERENCES quy_dinh_phi(ma_quy_dinh) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_phi_ql FOREIGN KEY (ma_quan_ly_duyet)
    REFERENCES tai_khoan(ma_tai_khoan) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT ck_phi_so_tien CHECK (so_tien > 0),
  CONSTRAINT ck_phi_anh CHECK (anh_minh_chung_urls IS NULL OR JSON_TYPE(anh_minh_chung_urls) = 'ARRAY'),
  KEY idx_phi_don (ma_don),
  KEY idx_phi_loai_thu (loai_phi, trang_thai_thu)
) ENGINE=InnoDB;

-- 18. Moi don toi da mot hoa don; phat hanh hoa don dien tu hop le can nha cung cap.
CREATE TABLE hoa_don (
  ma_hoa_don INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ma_don INT UNSIGNED NOT NULL UNIQUE,
  so_hoa_don VARCHAR(30) NULL UNIQUE,
  tong_thanh_toan DECIMAL(12,0) NOT NULL,
  ma_nguoi_duyet INT UNSIGNED NULL,
  trang_thai ENUM('ban_nhap','da_duyet','da_huy') NOT NULL DEFAULT 'ban_nhap',
  ngay_lap DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ngay_duyet DATETIME NULL,
  tep_hoa_don_url VARCHAR(500) NULL,
  CONSTRAINT fk_hd_don FOREIGN KEY (ma_don)
    REFERENCES don_thue(ma_don) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_hd_quan_ly FOREIGN KEY (ma_nguoi_duyet)
    REFERENCES tai_khoan(ma_tai_khoan) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT ck_hd_tien CHECK (tong_thanh_toan >= 0),
  CONSTRAINT ck_hd_duyet CHECK (trang_thai <> 'da_duyet'
                            OR (ma_nguoi_duyet IS NOT NULL AND ngay_duyet IS NOT NULL))
) ENGINE=InnoDB;

-- 19. Mot danh gia / don hoan tat; quan ly phan hoi ngay tai bang nay.
CREATE TABLE danh_gia (
  ma_danh_gia INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ma_don INT UNSIGNED NOT NULL UNIQUE,
  so_sao TINYINT UNSIGNED NOT NULL,
  noi_dung VARCHAR(1000) NULL,
  anh_danh_gia_urls JSON NULL,
  phan_hoi_quan_ly VARCHAR(1000) NULL,
  ma_nguoi_phan_hoi INT UNSIGNED NULL,
  ngay_danh_gia DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_dg_don FOREIGN KEY (ma_don)
    REFERENCES don_thue(ma_don) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_dg_ql FOREIGN KEY (ma_nguoi_phan_hoi)
    REFERENCES tai_khoan(ma_tai_khoan) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT ck_dg_sao CHECK (so_sao BETWEEN 1 AND 5),
  CONSTRAINT ck_dg_anh CHECK (anh_danh_gia_urls IS NULL OR JSON_TYPE(anh_danh_gia_urls) = 'ARRAY')
) ENGINE=InnoDB;

-- 20. Banner la noi dung website (tieu de, lien ket, thu tu), khong phai bang luu file anh.
CREATE TABLE banner (
  ma_banner SMALLINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tieu_de VARCHAR(120) NOT NULL,
  anh_banner_url VARCHAR(500) NOT NULL,
  lien_ket VARCHAR(500) NULL,
  thu_tu TINYINT UNSIGNED NOT NULL DEFAULT 0,
  dang_hien BOOLEAN NOT NULL DEFAULT TRUE
) ENGINE=InnoDB;

-- 21. Cau hinh mot dong. API Key chi luu MA HOA neu Admin doi key tren web.
-- Khoa giai ma giu trong ENV/Secret Manager, KHONG luu cung CSDL.
CREATE TABLE cau_hinh_he_thong (
  ma_cau_hinh TINYINT UNSIGNED PRIMARY KEY,
  giu_cho_phut SMALLINT UNSIGNED NOT NULL DEFAULT 10,
  dem_ve_sinh_phut SMALLINT UNSIGNED NOT NULL DEFAULT 120,
  phan_tram_coc TINYINT UNSIGNED NOT NULL DEFAULT 30,
  mo_hinh_chatbot VARCHAR(60) NOT NULL DEFAULT 'gemini',
  huong_dan_chatbot TEXT NULL,
  api_key_ma_hoa VARBINARY(512) NULL,
  ngay_cap_nhat DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT ck_cauhinh_mot_dong CHECK (ma_cau_hinh = 1),
  CONSTRAINT ck_cauhinh_gia_tri CHECK (giu_cho_phut > 0
     AND phan_tram_coc BETWEEN 1 AND 100)
) ENGINE=InnoDB;

INSERT INTO cau_hinh_he_thong (ma_cau_hinh, giu_cho_phut, dem_ve_sinh_phut,
    phan_tram_coc, mo_hinh_chatbot)
VALUES (1, 10, 120, 30, 'gemini');

-- ============================================================
-- QUAN TRONG: logic can lam trong backend, khong the thay bang CHECK/FK
-- 1) Dang ky: vai_tro khach_hang; nhan_su_chi_nhanh chi nhan vien/quan ly.
-- 2) Blacklist: khong cho dat xe/tao lai TK voi SDT, CCCD da bi khoa.
-- 3) Nhap don: LOCK dong xe (SELECT ... FOR UPDATE), kiem tra nhom
--    don co trang thai hieu luc, giu cho chua het han, bao duong va dem ve sinh.
-- 4) Don thue phai nhan tai chi nhanh xe tai thoi diem dat; sau nay xe
--    chuyen chi nhanh thi van giu thong tin chi nhanh cua don cu.
-- 5) Yeu cau co tai xe: chi phan cong nguoi hop le, khong trung lich.
-- 6) KYC va coc thanh cong moi duoc xac nhan/giao xe.
-- 7) Du 70% va OTP/chu ky xac nhan moi duoc check-in; tinh phat/hoan
--    va xac nhan thanh toan moi cho thanh ly hoa don.
-- 8) Chi danh gia khi don hoan thanh; toi da 5 anh qua ImageKit.
-- 9) Cap nhat voucher + thanh toan qua TRANSACTION, callback idempotent.
-- 10) Khong DELETE cac don/giao dich/hoa don da phat sinh; dung trang thai.
-- ============================================================
