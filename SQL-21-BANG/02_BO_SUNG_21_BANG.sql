-- Chay MOT LAN sau khi sao luu DB; khong tao them bang.
USE `tn_drive_gon_v3`;
ALTER TABLE chi_nhanh ADD gio_hoat_dong VARCHAR(100) NOT NULL DEFAULT '07:00-21:00';
ALTER TABLE tai_khoan ADD blacklist_chi_nhanh JSON NULL, ADD blacklist_toan_he_thong JSON NULL, ADD hang_gplx VARCHAR(20) NULL;
ALTER TABLE don_thue ADD ma_nhan_vien_giao_nhan INT UNSIGNED NULL, ADD CONSTRAINT fk_don_nv_giao_nhan FOREIGN KEY (ma_nhan_vien_giao_nhan,ma_chi_nhanh) REFERENCES nhan_su_chi_nhanh(ma_tai_khoan,ma_chi_nhanh);
ALTER TABLE lich_bao_duong ADD chi_phi_du_kien DECIMAL(12,0) NOT NULL DEFAULT 0;
ALTER TABLE quy_dinh_phi ADD nhom_phi ENUM('late','km','damage') NOT NULL DEFAULT 'damage';
ALTER TABLE cau_hinh_he_thong ADD han_hau_kiem_ngay SMALLINT UNSIGNED NOT NULL DEFAULT 15, ADD km_moi_ngay INT UNSIGNED NOT NULL DEFAULT 300, ADD nguong_hoan_gio SMALLINT UNSIGNED NOT NULL DEFAULT 3, ADD hoan_moi_gio DECIMAL(12,0) NOT NULL DEFAULT 50000, ADD chatbot_bat TINYINT(1) NOT NULL DEFAULT 1;
ALTER TABLE banner ADD mo_ta VARCHAR(500) NULL;
