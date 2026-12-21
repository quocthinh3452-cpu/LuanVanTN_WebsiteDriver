"use client";
import { money } from "@/lib/rules";
import { useBranchFees } from "../shared/useBranchFees";

export function CustomerFees({ branchId }: { branchId: string }) {
  const { policy, error, refresh } = useBranchFees(branchId, "public");
  const units = { late: "giờ", km: "km", damage: "lần" };

  return (
    <section className="fee-result" style={{ marginTop: 16, overflowWrap: "anywhere" }} aria-label="Phụ phí và bồi thường">
      <h3>Phụ phí &amp; bồi thường</h3>
      {error ? (
        <p role="alert">Chưa tải được bảng phí.{" "}
          <button type="button" className="btn btn-secondary" onClick={() => void refresh()}>Thử lại</button>
        </p>
      ) : !policy ? <p>Đang tải bảng phí…</p>
        : !policy.rules.length ? <p>Chi nhánh hiện không áp dụng phụ phí.</p> : (
          <>
            {policy.rules.some(r => r.kind === "km") && <p>Định mức {policy.kmPerDay} km/ngày thuê.</p>}
            {policy.rules.map(r => (
              <div key={r.id}>
                <span>{r.name}</span>
                <b style={{ flexShrink: 0 }}>{money(r.amount)}/{units[r.kind]}</b>
              </div>
            ))}
            <p>Các khoản này chỉ tính khi phát sinh lúc trả xe và chưa cộng vào tiền cọc.
              {" "}Mức áp dụng theo bảng phí chi nhánh tại thời điểm trả xe.</p>
          </>
        )}
    </section>
  );
}
