"use client";
import { useState } from "react";
import { unzipSync, strFromU8 } from "fflate";
import { useScope } from "../shared/helpers";
import { Panel } from "../shared/UI";

async function readTerms(file: File) {
  if (file.size > 2_000_000) throw Error();
  if (/\.txt$/i.test(file.name))
    return new TextDecoder("utf-8", { fatal: true }).decode(
      await file.arrayBuffer(),
    );
  if (!/\.docx$/i.test(file.name)) throw Error();
  const path = "word/document.xml";
  const xml = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter: (e) => e.name === path && e.originalSize <= 2_000_000,
  })[path];
  if (!xml || xml.length > 2_000_000) throw Error();
  const content = strFromU8(xml);
  if (content.includes("<!DOCTYPE")) throw Error();
  const doc = new DOMParser().parseFromString(content, "application/xml");
  if (doc.querySelector("parsererror")) throw Error();
  return Array.from(doc.getElementsByTagNameNS("*", "p"), (p) =>
    Array.from(p.getElementsByTagNameNS("*", "t"), (t) => t.textContent).join(
      "",
    ),
  ).join("\n");
}
export function ContractUpload() {
  const { command, toast } = useScope("manager");
  const [text, setText] = useState(""),
    [busy, setBusy] = useState(false),
    [checked, confirmRead] = useState(false);
  return (
    <Panel title="Mẫu hợp đồng chi nhánh">
      <details>
        <summary className="btn">Tải mẫu điều khoản mới</summary>
        <p>
          Chỉ tải phần điều khoản. Hệ thống tự điền khách, xe, lịch và số tiền.
          Word chỉ lấy chữ, hãy kiểm tra cả số thứ tự, bảng và nội dung trước
          khi phát hành.
        </p>
        <input
          type="file"
          accept=".txt,.docx"
          disabled={busy}
          onChange={async (e) => {
            const file = e.currentTarget.files?.[0];
            if (!file) return;
            e.currentTarget.value = "";
            setBusy(true);
            setText("");
            confirmRead(false);
            try {
              const value = (await readTerms(file))
                .replace(/\r\n?/g, "\n")
                .trim();
              if (!value || value.length > 12000) throw Error();
              setText(value);
            } catch {
              toast(
                "Hãy chọn DOCX hoặc TXT UTF-8 tối đa 2 MB, có nội dung tối đa 12.000 ký tự.",
                "bad",
              );
            } finally {
              setBusy(false);
            }
          }}
        />
        <textarea
          aria-label="Xem và sửa điều khoản"
          rows={12}
          style={{ width: "100%", lineHeight: 1.7 }}
          disabled={busy}
          maxLength={12000}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            confirmRead(false);
          }}
        />
        <label className="check-field">
          <input
            type="checkbox"
            checked={checked}
            disabled={busy || text.trim().length < 30}
            onChange={(e) => confirmRead(e.target.checked)}
          />
          Tôi đã kiểm tra nội dung và đồng ý áp dụng cho các đơn chưa ký tại chi
          nhánh.
        </label>
        <button
          className="btn"
          type="button"
          disabled={busy || !checked || text.trim().length < 30}
          onClick={async () => {
            setBusy(true);
            try {
              if (await command?.("contract-publish", { terms: text.trim() })) {
                toast("Đã phát hành mẫu mới.");
                setText("");
                confirmRead(false);
              }
            } catch {
              toast("Chưa thể phát hành mẫu. Vui lòng thử lại.", "bad");
            } finally {
              setBusy(false);
            }
          }}
        >
          Phát hành mẫu
        </button>
      </details>
    </Panel>
  );
}
