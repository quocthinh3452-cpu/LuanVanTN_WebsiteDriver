-- TN DRIVE V3.5 - MIGRATION CHO DB 21 BANG HIEN CO
-- CHI CHAY MOT LAN CHO DB tn_drive_gon_v2. KHONG PHAI SCRIPT KHOI TAO MOI.
-- SAO LUU DATABASE TRUOC KHI CHAY! CHAY TRONG MYSQL 8.0.16+.
-- Can ket noi backend dung tai khoan duoc cap quyen CSDL.
-- 1) Tai thoi diem tra xe, don_thue = hoan_thanh va khoa quyen danh_gia mo ngay.
-- 2) Qua trinh theo doi phat nguoi la trang thai doc lap tai don_thue.
-- 3) Chi co phat nguoi da xac minh moi tao du lieu phi_phat_sinh.

USE tn_drive_gon_v2;

-- KIEM TRA TRUOC KHI DOI SCHEMA: CHAN NEU CON DON TREO CHUA CO CHECK-OUT.
-- MySQL CLI/Workbench chap nhan DELIMITER. Bao loi de khong bi mat trang thai cu.
DELIMITER $$
CREATE PROCEDURE tn_drive_v35_assert_no_pending()
BEGIN
  IF EXISTS (SELECT 1 FROM don_thue AS d WHERE d.trang_thai = 'cho_ra_soat_phat_nguoi' AND NOT EXISTS (SELECT 1 FROM bien_ban_giao_nhan AS bb WHERE bb.ma_don=d.ma_don AND bb.loai_bien_ban='nhan' AND bb.da_xac_nhan=TRUE)) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Con don cho_ra_soat_phat_nguoi chua co bien ban tra xe da xac nhan';
  END IF;
END$$
DELIMITER ;
CALL tn_drive_v35_assert_no_pending();
DROP PROCEDURE tn_drive_v35_assert_no_pending;


-- 1. Them cac cot hau kiem, chua thay doi trang thai don thue hien tai.
ALTER TABLE don_thue
  ADD COLUMN trang_thai_ra_soat_phat_nguoi ENUM('chua_ra_soat','dang_theo_doi',
    'phat_hien_vi_pham','da_xu_ly','ket_thuc_theo_doi') NOT NULL DEFAULT 'chua_ra_soat',
  ADD COLUMN ngay_bat_dau_ra_soat DATETIME NULL,
  ADD COLUMN ngay_ket_thuc_ra_soat DATETIME NULL,
  ADD COLUMN ma_quan_ly_ra_soat INT UNSIGNED NULL,
  ADD COLUMN ghi_chu_hau_kiem VARCHAR(500) NULL,
  ADD CONSTRAINT fk_don_ql_hau_kiem FOREIGN KEY (ma_quan_ly_ra_soat)
    REFERENCES tai_khoan(ma_tai_khoan) ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD KEY idx_don_hau_kiem (ma_chi_nhanh, trang_thai_ra_soat_phat_nguoi);

-- 2. Don cu 'cho_ra_soat_phat_nguoi' co bien ban nhan xe duoc xac nhan:
--    chuyen ngay thanh hoan_thanh; manager tiep tuc theo doi.
UPDATE don_thue AS d
SET d.trang_thai = 'hoan_thanh',
    d.trang_thai_ra_soat_phat_nguoi = 'dang_theo_doi',
    d.ngay_bat_dau_ra_soat = (
       SELECT MAX(bb.thoi_gian)
       FROM bien_ban_giao_nhan bb
       WHERE bb.ma_don = d.ma_don AND bb.loai_bien_ban = 'nhan'
         AND bb.da_xac_nhan = TRUE
    ),
    d.ghi_chu_hau_kiem = 'Du lieu cu chuyen trang thai: da nhan xe, dang theo doi phat nguoi.'
WHERE d.trang_thai = 'cho_ra_soat_phat_nguoi'
  AND EXISTS (
     SELECT 1 FROM bien_ban_giao_nhan bb
     WHERE bb.ma_don = d.ma_don AND bb.loai_bien_ban = 'nhan'
       AND bb.da_xac_nhan = TRUE
  );

-- 3. Bao cao de kiem tra cac don cu cho_ra_soat nhung chua co bien ban nhan.
--    Can xu ly thu cong truoc khi bo gia tri enum cu (khong tu suy dien da tra xe).
SELECT d.ma_don, d.trang_thai, d.ma_chi_nhanh
FROM don_thue d
WHERE d.trang_thai = 'cho_ra_soat_phat_nguoi';

-- 4. Với các đơn đã hoàn thành từ trước, coi như đã kết thúc rà soát theo luồng cũ
--    NHUNG KHONG TU GAN NGAY KET THUC GIA, CAN KIEM TRA LAI TAI CAC DON LICH SU.
UPDATE don_thue
SET trang_thai_ra_soat_phat_nguoi = 'ket_thuc_theo_doi'
WHERE trang_thai = 'hoan_thanh'
  AND trang_thai_ra_soat_phat_nguoi = 'chua_ra_soat';

-- 5. Goi bo gia tri enum cu CHI SAU KHI DA XAC NHAN KHONG CON DON BI TREO.
--    MySQL co the can doi bang trong qua trinh ALTER; chay luc it truy cap.
ALTER TABLE don_thue MODIFY COLUMN trang_thai
  ENUM('cho_coc','da_coc','da_xac_nhan','dang_thue','hoan_thanh','da_huy')
  NOT NULL DEFAULT 'cho_coc';

-- 6. Ghi nhan trang thai thu phat nguoi rieng; thoi diem vi pham va ma thong bao.
ALTER TABLE phi_phat_sinh
  ADD COLUMN ma_thong_bao_phat VARCHAR(100) NULL UNIQUE,
  ADD COLUMN thoi_gian_vi_pham DATETIME NULL,
  ADD COLUMN trang_thai_thu ENUM('chua_thu','da_thu') NOT NULL DEFAULT 'chua_thu',
  ADD COLUMN ngay_thu DATETIME NULL,
  ADD KEY idx_phi_loai_thu (loai_phi, trang_thai_thu);

-- 7. Kiem tra ket qua.
SELECT COUNT(*) AS so_bang FROM information_schema.tables
WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE';
SHOW COLUMNS FROM don_thue;
SHOW COLUMNS FROM phi_phat_sinh;
