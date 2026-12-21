-- MySQL 8. Chọn đúng CSDL của TN DRIVE và sao lưu trước khi chạy.
-- Chỉ chạy một lần, trước khi khởi động phiên bản backend mới.
-- Không xóa hay thay đổi đơn thuê, giá, cọc hoặc lịch nhân viên.
SET @first_install = (
    SELECT COUNT(*) = 0 FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'cau_hinh_he_thong'
      AND column_name IN ('dat_truoc_tu_lai_gio', 'dat_truoc_co_tai_xe_gio', 'thue_toi_thieu_gio')
);
SET @ddl = IF(@first_install,
    'ALTER TABLE cau_hinh_he_thong
        ADD COLUMN dat_truoc_tu_lai_gio SMALLINT UNSIGNED NOT NULL DEFAULT 2,
        ADD COLUMN dat_truoc_co_tai_xe_gio SMALLINT UNSIGNED NOT NULL DEFAULT 4,
        ADD COLUMN thue_toi_thieu_gio SMALLINT UNSIGNED NOT NULL DEFAULT 24,
        ALTER COLUMN dem_ve_sinh_phut SET DEFAULT 60',
    'SELECT 1 AS already_installed');
PREPARE tn_booking_hours FROM @ddl;
EXECUTE tn_booking_hours;
DEALLOCATE PREPARE tn_booking_hours;

-- Chạy lại không ghi đè những giá trị Admin đã lưu.
UPDATE cau_hinh_he_thong SET dem_ve_sinh_phut = 60
WHERE ma_cau_hinh = 1 AND @first_install
  AND dat_truoc_tu_lai_gio = 2 AND dat_truoc_co_tai_xe_gio = 4 AND thue_toi_thieu_gio = 24;

SELECT dat_truoc_tu_lai_gio, dat_truoc_co_tai_xe_gio, thue_toi_thieu_gio, dem_ve_sinh_phut
FROM cau_hinh_he_thong WHERE ma_cau_hinh = 1;
