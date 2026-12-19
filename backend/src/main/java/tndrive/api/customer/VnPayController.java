package tndrive.api.customer;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import tndrive.application.usecase.RentalDocuments;
import tndrive.infrastructure.payment.VnPayService;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.LinkedHashMap;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class VnPayController {

    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final String TX_PENDING = "cho_xu_ly";
    private static final String TX_SUCCESS = "thanh_cong";
    private static final String TX_FAILED = "that_bai";

    private final JdbcTemplate jdbc;
    private final VnPayService vnPay;

    public VnPayController(JdbcTemplate jdbc, VnPayService vnPay) {
        this.jdbc = jdbc;
        this.vnPay = vnPay;
    }

    public record VnPayInitRequest(boolean agreed, @NotBlank String contract) {}
    public record VnPayInitResponse(String paymentUrl, String txnRef) {}

    @PostMapping("/customer/bookings/{bookingId}/deposit/vnpay")
    @Transactional
    public VnPayInitResponse initVnPayDeposit(
            Authentication auth,
            @PathVariable long bookingId,
            @Valid @RequestBody VnPayInitRequest r,
            HttpServletRequest request
    ) {
        try {
            System.err.println("[VNPay] 0. Nhan request thanh toan don #" + bookingId + " user=" + auth.getName());

            var rows = jdbc.queryForList("""
                    SELECT d.ma_don, d.tien_coc, d.trang_thai, d.gio_giu_cho_den
                    FROM don_thue d
                    JOIN tai_khoan tk ON tk.ma_tai_khoan = d.ma_khach_hang
                    WHERE d.ma_don = ? AND tk.so_dien_thoai = ? FOR UPDATE
                    """, bookingId, auth.getName());
            if (rows.isEmpty()) {
                throw new IllegalArgumentException("Không tìm thấy đơn thuê.");
            }

            var row = rows.get(0);
            if (!"cho_coc".equals(row.get("trang_thai"))) {
                throw new IllegalArgumentException("Đơn không ở trạng thái chờ cọc.");
            }

            LocalDateTime now = LocalDateTime.now(VN_ZONE);
            Object expObj = row.get("gio_giu_cho_den");
            LocalDateTime exp = (expObj instanceof LocalDateTime ldt)
                    ? ldt
                    : (expObj instanceof Timestamp ts ? ts.toLocalDateTime() : null);
            if (exp == null || !exp.isAfter(now)) {
                throw new IllegalArgumentException("Đã hết thời gian giữ chỗ, vui lòng đặt lại xe.");
            }

            if (!r.agreed() || !RentalDocuments.preview(jdbc, bookingId, auth.getName()).equals(r.contract())) {
                throw new IllegalArgumentException("Vui lòng xem và đồng ý bản hợp đồng hiện tại.");
            }

            System.err.println("[VNPay] 1. Bat dau RentalDocuments.save cho don #" + bookingId);
            RentalDocuments.save(jdbc, bookingId, r.contract(), "customer");

            BigDecimal deposit = toBigDecimal(row.get("tien_coc"));
            long amountVnd = deposit.setScale(0, RoundingMode.HALF_UP).longValueExact();
            String txnRef = "TND" + bookingId + "T" + System.currentTimeMillis();

            System.err.println("[VNPay] 2. Bat dau INSERT giao_dich txnRef=" + txnRef);
            jdbc.update("""
                    INSERT INTO giao_dich (ma_don, loai_giao_dich, phuong_thuc, so_tien, ma_giao_dich_cong, trang_thai)
                    VALUES (?, 'tien_coc', 'vnpay', ?, ?, ?)
                    """, bookingId, deposit, txnRef, TX_PENDING);

            String orderInfo = "Dat coc don thue xe TN DRIVE " + bookingId;
            String ip = firstNonBlank(request.getHeader("X-Forwarded-For"), request.getRemoteAddr());
            LocalDateTime vnpExpire = exp.isBefore(now.plusMinutes(15)) ? exp : now.plusMinutes(15);

            System.err.println("[VNPay] 3. Bat dau createPaymentUrl");
            String paymentUrl = vnPay.createPaymentUrl(txnRef, amountVnd, orderInfo, ip, vnpExpire);

            System.err.println("[VNPay] 4. Tao URL thanh cong cho don #" + bookingId);
            return new VnPayInitResponse(paymentUrl, txnRef);
        } catch (Exception ex) {
            System.err.println("[VNPay] LOI initVnPayDeposit don #" + bookingId + ": "
                    + ex.getClass().getName() + " - " + ex.getMessage());
            ex.printStackTrace(System.err);
            throw ex;
        }
    }

    @GetMapping("/public/payments/vnpay/return")
    @Transactional
    public ResponseEntity<Void> handleReturn(@RequestParam Map<String, String> params) {
        Map<String, String> result = processCallback(params);
        String rspCode = result.get("RspCode");
        String bookingId = result.getOrDefault("bookingId", "");
        String txnRef = params.getOrDefault("vnp_TxnRef", "");
        String vnpCode = params.getOrDefault("vnp_ResponseCode", "");
        String vnpTxStatus = params.getOrDefault("vnp_TransactionStatus", "");

        boolean vnpSuccess = "00".equals(vnpCode) && "00".equals(vnpTxStatus);
        String state;
        if (("00".equals(rspCode) && vnpSuccess) || "02".equals(rspCode)) {
            state = "success";
        } else if ("97".equals(rspCode)) {
            state = "invalid_signature";
        } else {
            state = "failed";
        }

        String redirectUrl = vnPay.getFrontendReturnUrl()
                + "?payment=" + enc(state)
                + (bookingId.isBlank() ? "" : "&bookingId=" + enc(bookingId))
                + (txnRef.isBlank() ? "" : "&txnRef=" + enc(txnRef))
                + (vnpCode.isBlank() ? "" : "&code=" + enc(vnpCode));

        return ResponseEntity.status(HttpStatus.FOUND).location(URI.create(redirectUrl)).build();
    }

    @GetMapping("/public/payments/vnpay/ipn")
    @Transactional
    public Map<String, String> handleIpn(@RequestParam Map<String, String> params) {
        Map<String, String> result = processCallback(params);
        return Map.of(
                "RspCode", result.get("RspCode"),
                "Message", result.get("Message")
        );
    }

    private Map<String, String> processCallback(Map<String, String> params) {
        Map<String, String> out = new LinkedHashMap<>();
        if (!vnPay.verifySignature(params)) {
            out.put("RspCode", "97");
            out.put("Message", "Invalid Checksum");
            return out;
        }

        String txnRef = params.get("vnp_TxnRef");
        if (txnRef == null || txnRef.isBlank()) {
            out.put("RspCode", "01");
            out.put("Message", "Order not Found");
            return out;
        }

        var txRows = jdbc.queryForList("""
                SELECT ma_don, so_tien, trang_thai
                FROM giao_dich
                WHERE ma_giao_dich_cong = ? AND phuong_thuc = 'vnpay'
                FOR UPDATE
                """, txnRef);
        if (txRows.isEmpty()) {
            out.put("RspCode", "01");
            out.put("Message", "Order not Found");
            return out;
        }

        var tx = txRows.get(0);
        long bookingId = ((Number) tx.get("ma_don")).longValue();
        String currentTxStatus = String.valueOf(tx.get("trang_thai"));
        out.put("bookingId", String.valueOf(bookingId));

        long expectedAmount = toBigDecimal(tx.get("so_tien"))
                .multiply(BigDecimal.valueOf(100))
                .setScale(0, RoundingMode.HALF_UP)
                .longValueExact();
        long receivedAmount;
        try {
            receivedAmount = Long.parseLong(params.getOrDefault("vnp_Amount", "-1"));
        } catch (NumberFormatException ex) {
            receivedAmount = -1L;
        }
        if (receivedAmount != expectedAmount) {
            out.put("RspCode", "04");
            out.put("Message", "Invalid Amount");
            return out;
        }

        // Chống xử lý trùng nếu Return hoặc IPN gọi lại lần 2
        if (TX_SUCCESS.equals(currentTxStatus)) {
            out.put("RspCode", "02");
            out.put("Message", "Order already confirmed");
            return out;
        }

        String responseCode = params.getOrDefault("vnp_ResponseCode", "");
        String transactionStatus = params.getOrDefault("vnp_TransactionStatus", "");
        boolean paidOk = "00".equals(responseCode) && "00".equals(transactionStatus);

        if (!paidOk) {
            if (TX_PENDING.equals(currentTxStatus)) {
                jdbc.update("UPDATE giao_dich SET trang_thai = ? WHERE ma_giao_dich_cong = ?", TX_FAILED, txnRef);
            }
            out.put("RspCode", "00");
            out.put("Message", "Confirm Failed");
            return out;
        }

        var bookingRows = jdbc.queryForList("""
                SELECT trang_thai, ma_voucher FROM don_thue WHERE ma_don = ? FOR UPDATE
                """, bookingId);
        if (bookingRows.isEmpty()) {
            out.put("RspCode", "01");
            out.put("Message", "Order not Found");
            return out;
        }
        var booking = bookingRows.get(0);
        String bookingStatus = String.valueOf(booking.get("trang_thai"));

        jdbc.update("UPDATE giao_dich SET trang_thai = ? WHERE ma_giao_dich_cong = ?", TX_SUCCESS, txnRef);

        if ("cho_coc".equals(bookingStatus)) {
            if (booking.get("ma_voucher") != null) {
                jdbc.update("UPDATE voucher SET so_luot_da_dung = so_luot_da_dung + 1 WHERE ma_voucher = ?",
                        booking.get("ma_voucher"));
            }
            Integer kycCount = jdbc.queryForObject("""
                    SELECT COUNT(*) FROM ho_so_kyc k JOIN don_thue d ON d.ma_khach_hang = k.ma_tai_khoan
                    WHERE d.ma_don = ? AND k.trang_thai = 'da_duyet' AND k.ngay_het_han_gplx >= DATE(d.ngay_tra)
                    """, Integer.class, bookingId);
            String nextStatus = (kycCount != null && kycCount > 0) ? "da_xac_nhan" : "da_coc";
            jdbc.update("UPDATE don_thue SET trang_thai = ? WHERE ma_don = ?", nextStatus, bookingId);
        }

        out.put("RspCode", "00");
        out.put("Message", "Confirm Success");
        return out;
    }

    private BigDecimal toBigDecimal(Object val) {
        return val instanceof BigDecimal bd ? bd : new BigDecimal(val.toString());
    }

    private String firstNonBlank(String a, String b) {
        return (a != null && !a.isBlank()) ? a : b;
    }

    private String enc(String v) {
        return URLEncoder.encode(v, StandardCharsets.UTF_8);
    }
}
