-- MySQL 8. Chọn CSDL TN DRIVE trước khi chạy. Sao lưu trước khi đổi kiểu cột.
-- TEXT giới hạn theo byte. Cần đủ chỗ cho 100.000 ký tự và thông tin đơn khi ký.
-- Giữ nguyên cột nếu đã là MEDIUMTEXT hoặc LONGTEXT.
SET @sql_terms = IF(EXISTS(
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'mau_hop_dong'
      AND column_name = 'terms' AND data_type IN ('tinytext', 'text', 'varchar')
), 'ALTER TABLE mau_hop_dong MODIFY COLUMN terms MEDIUMTEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL',
   'SELECT 1 AS da_kiem_tra_mau');
PREPARE tn_contract FROM @sql_terms;
EXECUTE tn_contract;
DEALLOCATE PREPARE tn_contract;

SET @sql_body = IF(EXISTS(
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'hop_dong'
      AND column_name = 'body' AND data_type IN ('tinytext', 'text', 'varchar')
), 'ALTER TABLE hop_dong MODIFY COLUMN body MEDIUMTEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL',
   'SELECT 1 AS da_kiem_tra_hop_dong');
PREPARE tn_contract FROM @sql_body;
EXECUTE tn_contract;
DEALLOCATE PREPARE tn_contract;

-- Kiểm tra có đủ hai dòng, kiểu mediumtext hoặc longtext.
SELECT table_name, column_name, data_type
FROM information_schema.columns
WHERE table_schema = DATABASE()
  AND ((table_name = 'mau_hop_dong' AND column_name = 'terms')
    OR (table_name = 'hop_dong' AND column_name = 'body'));
