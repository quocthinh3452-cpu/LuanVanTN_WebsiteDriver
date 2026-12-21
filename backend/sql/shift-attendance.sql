-- MySQL 8. Chọn CSDL TN DRIVE và sao lưu trước khi chạy.
-- Ca cũ luôn chờ xác nhận. Chạy lại không đặt lại số công đã duyệt.
-- InnoDB bảo đảm cả nhóm cùng lưu hoặc cùng hủy khi có lỗi.
SET @engine = (SELECT ENGINE FROM information_schema.tables
  WHERE table_schema = DATABASE() AND table_name = 'lich_lam_viec');
SET @columns = (SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'lich_lam_viec'
    AND column_name IN ('trang_thai_cong','gio_vao_thuc_te','gio_ra_thuc_te',
      'phut_nghi','ghi_chu_cong','ma_nguoi_xac_nhan','thoi_gian_xac_nhan'));
SET @ddl = IF(@columns = 7,
  IF(@engine = 'InnoDB','SELECT 1 AS da_cai_dat','ALTER TABLE lich_lam_viec ENGINE=InnoDB'),
  CONCAT('ALTER TABLE lich_lam_viec ',
    IF(@engine = 'InnoDB','','ENGINE=InnoDB, '),
    'ADD COLUMN trang_thai_cong ENUM(''cho_xac_nhan'',''da_xac_nhan'',''vang'') NOT NULL DEFAULT ''cho_xac_nhan'',
     ADD COLUMN gio_vao_thuc_te DATETIME NULL,
     ADD COLUMN gio_ra_thuc_te DATETIME NULL,
     ADD COLUMN phut_nghi SMALLINT UNSIGNED NOT NULL DEFAULT 0,
     ADD COLUMN ghi_chu_cong VARCHAR(255) NULL,
     ADD COLUMN ma_nguoi_xac_nhan INT UNSIGNED NULL,
     ADD COLUMN thoi_gian_xac_nhan DATETIME NULL'));
PREPARE tn_attendance FROM @ddl;
EXECUTE tn_attendance;
DEALLOCATE PREPARE tn_attendance;
SELECT trang_thai_cong, COUNT(*) AS so_ca FROM lich_lam_viec GROUP BY trang_thai_cong;
