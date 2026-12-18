-- phpMyAdmin SQL Dump
-- version 5.2.1
-- https://www.phpmyadmin.net/
--
-- Host: 127.0.0.1:3306
-- Generation Time: Dec 18, 2026 at 10:29 AM
-- Server version: 9.1.0
-- PHP Version: 8.3.14

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Database: `tn_drive_archive`
--

-- --------------------------------------------------------

--
-- Table structure for table `contracts`
--

DROP TABLE IF EXISTS `contracts`;
CREATE TABLE IF NOT EXISTS `contracts` (
  `booking_id` int UNSIGNED NOT NULL,
  `customer_id` int UNSIGNED NOT NULL,
  `branch_id` int UNSIGNED NOT NULL,
  `accepted_by` varchar(24) NOT NULL,
  `accepted_at` datetime DEFAULT CURRENT_TIMESTAMP,
  `body` text NOT NULL,
  PRIMARY KEY (`booking_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

--
-- Dumping data for table `contracts`
--

INSERT INTO `contracts` (`booking_id`, `customer_id`, `branch_id`, `accepted_by`, `accepted_at`, `body`) VALUES
(18, 15, 1, 'customer', '2026-12-18 16:16:00', 'TN DRIVE  |  HỢP ĐỒNG THUÊ XE #18  ·  Phiên bản 1\nBên cho thuê: TN Drive – TN DRIVE Binh Tan\nBên thuê: Nguyệt Anh · 0827270274\nXe: Toyota Vios · TN-MAU-1-1 · Có tài xế\nNhận: 2026-12-21T16:14  –  Trả: 2026-12-24T16:14\nTiền xe: 2.040.000 ₫  ·  Tài xế: 1.050.000 ₫\nDịch vụ: Không (0 ₫)  ·  Giảm giá: 0 ₫\nTổng: 3.090.000 ₫  ·  Cọc: 927.000 ₫  ·  Thu khi giao xe: 2.163.000 ₫\n\n1. Tiền cọc được trừ vào tổng tiền thuê. Khách chủ động hủy sau khi đặt cọc sẽ mất toàn bộ tiền cọc.\n2. Khách cung cấp giấy tờ hợp lệ để xác minh trước khi nhận xe. Hai bên kiểm tra tình trạng, số km và nhiên liệu khi giao và trả xe.\n3. Khách trả xe đúng hạn. Phí trễ giờ, vượt km, hư hỏng và khoản hoàn nếu có được đối chiếu khi trả xe theo quy định chi nhánh. Phạt nguội phát sinh trong thời gian thuê được đối chiếu riêng theo chứng từ.\n');

-- --------------------------------------------------------

--
-- Table structure for table `contract_template`
--

DROP TABLE IF EXISTS `contract_template`;
CREATE TABLE IF NOT EXISTS `contract_template` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `branch_id` bigint NOT NULL,
  `created_by` bigint NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `terms` text NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_template_branch` (`branch_id`,`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `locked_account`
--

DROP TABLE IF EXISTS `locked_account`;
CREATE TABLE IF NOT EXISTS `locked_account` (
  `account_id` int UNSIGNED NOT NULL,
  `full_name` varchar(100) DEFAULT NULL,
  `phone` varchar(15) DEFAULT NULL,
  `account_role` varchar(24) DEFAULT NULL,
  `branch_name` varchar(150) DEFAULT NULL,
  `license_class` varchar(20) DEFAULT NULL,
  `created_at` datetime DEFAULT NULL,
  `temporary_reason` varchar(255) DEFAULT NULL,
  `reason` varchar(255) NOT NULL,
  `locked_by` int UNSIGNED NOT NULL,
  `locked_at` datetime DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`account_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

--
-- Dumping data for table `locked_account`
--

INSERT INTO `locked_account` (`account_id`, `full_name`, `phone`, `account_role`, `branch_name`, `license_class`, `created_at`, `temporary_reason`, `reason`, `locked_by`, `locked_at`) VALUES
(7, 'Hồ Quốc Thịnh', '0900000001', 'quan_ly', 'TN DRIVE Go Vap', '', '2026-12-02 23:20:55', 'nghỉ việc', 'thôi việc chính thức', 6, '2026-12-18 05:36:07');
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
