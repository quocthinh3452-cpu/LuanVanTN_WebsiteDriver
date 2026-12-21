-- MySQL 8. Chọn đúng cơ sở dữ liệu TN DRIVE, sao lưu và dừng BE trước khi nhập.
-- Không tạo bảng, không xóa dữ liệu. Có thể chạy lại mà không đặt lại phí.
SET @missing = (SELECT COUNT(*) = 0 FROM information_schema.columns
    WHERE table_schema=DATABASE() AND table_name='quy_dinh_phi' AND column_name='ngay_xoa');
SET @old_engine = (SELECT ENGINE = 'MyISAM' FROM information_schema.tables
    WHERE table_schema=DATABASE() AND table_name='quy_dinh_phi');
SET @fee_sql = IF(@missing,
    CONCAT('ALTER TABLE quy_dinh_phi ',IF(@old_engine,'ENGINE=InnoDB, ',''),
           'ADD COLUMN ngay_xoa DATETIME NULL DEFAULT NULL'),
    IF(@old_engine,'ALTER TABLE quy_dinh_phi ENGINE=InnoDB','SELECT 1 AS da_cai_dat'));
PREPARE tn_fee FROM @fee_sql;
EXECUTE tn_fee;
DEALLOCATE PREPARE tn_fee;

-- Check-out ghi biên bản, từng khoản phí, thanh toán, trạng thái đơn và xe
-- trong cùng giao dịch. Chỉ chuyển các bảng còn dùng MyISAM trong bản cũ.
SET @fee_sql = IF(EXISTS(SELECT 1 FROM information_schema.tables
    WHERE table_schema=DATABASE() AND table_name='phi_phat_sinh' AND ENGINE='MyISAM'),
    'ALTER TABLE phi_phat_sinh ENGINE=InnoDB','SELECT 1 AS da_kiem_tra');
PREPARE tn_fee FROM @fee_sql;
EXECUTE tn_fee;
DEALLOCATE PREPARE tn_fee;

SET @fee_sql = IF(EXISTS(SELECT 1 FROM information_schema.tables
    WHERE table_schema=DATABASE() AND table_name='bien_ban_giao_nhan' AND ENGINE='MyISAM'),
    'ALTER TABLE bien_ban_giao_nhan ENGINE=InnoDB','SELECT 1 AS da_kiem_tra');
PREPARE tn_fee FROM @fee_sql;
EXECUTE tn_fee;
DEALLOCATE PREPARE tn_fee;

SET @fee_sql = IF(EXISTS(SELECT 1 FROM information_schema.tables
    WHERE table_schema=DATABASE() AND table_name='giao_dich' AND ENGINE='MyISAM'),
    'ALTER TABLE giao_dich ENGINE=InnoDB','SELECT 1 AS da_kiem_tra');
PREPARE tn_fee FROM @fee_sql;
EXECUTE tn_fee;
DEALLOCATE PREPARE tn_fee;

SET @fee_sql = IF(EXISTS(SELECT 1 FROM information_schema.tables
    WHERE table_schema=DATABASE() AND table_name='don_thue' AND ENGINE='MyISAM'),
    'ALTER TABLE don_thue ENGINE=InnoDB','SELECT 1 AS da_kiem_tra');
PREPARE tn_fee FROM @fee_sql;
EXECUTE tn_fee;
DEALLOCATE PREPARE tn_fee;

SET @fee_sql = IF(EXISTS(SELECT 1 FROM information_schema.tables
    WHERE table_schema=DATABASE() AND table_name='xe' AND ENGINE='MyISAM'),
    'ALTER TABLE xe ENGINE=InnoDB','SELECT 1 AS da_kiem_tra');
PREPARE tn_fee FROM @fee_sql;
EXECUTE tn_fee;
DEALLOCATE PREPARE tn_fee;

SELECT ma_chi_nhanh,nhom_phi,COUNT(*) AS dang_bat
FROM quy_dinh_phi WHERE ngay_xoa IS NULL AND dang_ap_dung=1
GROUP BY ma_chi_nhanh,nhom_phi;
