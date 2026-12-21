"use client";
import { useRef, useState } from "react";
import { unzipSync } from "fflate";
import { useScope } from "../shared/helpers";
import { Panel } from "../shared/UI";

const MAX_FILE_MB = 20;
const MAX_BYTES = MAX_FILE_MB * 1024 * 1024;
const MAX_TERMS = 100_000;
const MIN_TERMS = 30;
const count = (n: number) => n.toLocaleString("vi-VN");
const invalidChar = /[^\t\n\x20-\uFFFF]|\uFFFE|\uFFFF/;

class TemplateError extends Error {}

function decode(data: Uint8Array) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(data);
  } catch {
    throw new TemplateError("Không đọc được văn bản. Hãy lưu lại file ở định dạng DOCX hoặc TXT UTF-8.");
  }
}

async function readTerms(file: File) {
  if (!/\.(txt|docx)$/i.test(file.name))
    throw new TemplateError("Chỉ hỗ trợ file Word (.docx) hoặc văn bản (.txt) mã hóa UTF-8.");
  if (!file.size) throw new TemplateError("File đã chọn đang trống.");
  if (file.size > MAX_BYTES)
    throw new TemplateError(`File vượt quá ${MAX_FILE_MB} MB. Hãy giảm dung lượng rồi chọn lại.`);

  const data = new Uint8Array(await file.arrayBuffer());
  if (/\.txt$/i.test(file.name)) return decode(data);

  // Chỉ giải nén phần văn bản chính, bỏ qua ảnh và tệp đính kèm trong Word.
  const path = "word/document.xml";
  let found = false;
  const xml = unzipSync(data, {
    filter: (entry) => {
      if (entry.name !== path) return false;
      if (found) throw new TemplateError("File Word chứa nhiều phần nội dung chính. Hãy lưu lại thành DOCX mới.");
      found = true;
      if (entry.originalSize > MAX_BYTES || entry.size > MAX_BYTES)
        throw new TemplateError(`Phần nội dung Word sau giải nén vượt ${MAX_FILE_MB} MB. Hãy đơn giản hóa định dạng.`);
      return true;
    },
  })[path];
  if (!xml?.length || xml.length > MAX_BYTES) throw new TemplateError("Không tìm thấy nội dung trong file DOCX.");
  const content = decode(xml);
  if (content.includes("<!DOCTYPE")) throw new TemplateError("File Word có cấu trúc không được hỗ trợ.");
  const doc = new DOMParser().parseFromString(content, "application/xml");
  if (doc.querySelector("parsererror")) throw new TemplateError("Nội dung Word không hợp lệ. Hãy lưu lại file DOCX.");
  return Array.from(doc.getElementsByTagNameNS("*", "p"), (p) =>
    Array.from(p.getElementsByTagNameNS("*", "t"), (t) => t.textContent).join(""),
  ).join("\n");
}

export function ContractUpload() {
  const { command, toast } = useScope("manager");
  const [text, setText] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"reading" | "saving" | null>(null);
  const [checked, confirmRead] = useState(false);
  const terms = text.trim();
  const valid = terms.length >= MIN_TERMS && terms.length <= MAX_TERMS && !invalidChar.test(terms);

  return (
    <Panel title="Mẫu hợp đồng chi nhánh">
      <details>
        <summary className="btn">Tải mẫu điều khoản mới</summary>
        <p style={{ margin: "12px 0 6px" }}>
          Chọn DOCX hoặc TXT UTF-8 tối đa {MAX_FILE_MB} MB, từ {MIN_TERMS} đến {count(MAX_TERMS)} ký tự.
          Hệ thống tự điền khách, xe, lịch và số tiền.
        </p>
        <p>File Word chỉ lấy phần chữ. Hãy kiểm tra lại số thứ tự và nội dung bảng trước khi phát hành.</p>
        <input
          type="file"
          ref={fileInput}
          aria-label="Chọn mẫu điều khoản hợp đồng"
          accept=".txt,.docx"
          style={{ margin: "12px 0", maxWidth: "100%" }}
          disabled={!!busy}
          onChange={async (e) => {
            const input = e.currentTarget;
            const file = input.files?.[0];
            if (!file) return;
            setBusy("reading");
            setText("");
            confirmRead(false);
            try {
              const value = (await readTerms(file)).replace(/\r\n?/g, "\n").trim();
              if (!value) throw new TemplateError("Không tìm thấy chữ trong file. Hãy chọn mẫu có điều khoản dạng văn bản.");
              if (invalidChar.test(value)) throw new TemplateError("Mẫu chứa ký tự không hợp lệ. Hãy kiểm tra lại định dạng.");
              if (value.length > MAX_TERMS)
                throw new TemplateError(`Mẫu có ${count(value.length)} ký tự. Giới hạn là ${count(MAX_TERMS)} ký tự.`);
              setText(value);
            } catch (err) {
              input.value = "";
              toast(err instanceof TemplateError ? err.message : "Không đọc được file. Hãy kiểm tra file có bị lỗi hoặc đặt mật khẩu không.", "bad");
            } finally {
              setBusy(null);
            }
          }}
        />
        <p role="status" style={{ overflowWrap: "anywhere", marginBottom: 6 }}>
          {busy === "reading" ? "Đang đọc mẫu…" : "Nội dung điều khoản"}
          {" · "}{count(text.length)} / {count(MAX_TERMS)} ký tự
        </p>
        <textarea
          aria-label="Xem và sửa điều khoản"
          rows={12}
          style={{ width: "100%", lineHeight: 1.7 }}
          disabled={!!busy}
          maxLength={MAX_TERMS}
          value={text}
          onPaste={(e) => {
            const { selectionStart, selectionEnd } = e.currentTarget;
            const pasted = e.clipboardData.getData("text/plain").replace(/\r\n?/g, "\n");
            if (text.length - (selectionEnd - selectionStart) + pasted.length > MAX_TERMS) {
              e.preventDefault();
              toast(`Chưa dán nội dung vì sẽ vượt ${count(MAX_TERMS)} ký tự.`, "bad");
            }
          }}
          onChange={(e) => {
            setText(e.target.value);
            confirmRead(false);
          }}
        />
        {text && !valid && <p role="alert">Cần ít nhất {MIN_TERMS} ký tự và không chứa ký tự điều khiển bất hợp lệ.</p>}
        <label className="check-field">
          <input
            type="checkbox"
            checked={checked}
            disabled={!!busy || !valid}
            onChange={(e) => confirmRead(e.target.checked)}
          />
          Tôi đã kiểm tra nội dung và đồng ý áp dụng cho các đơn chưa ký tại chi nhánh.
        </label>
        <button
          className="btn"
          type="button"
          disabled={!!busy || !checked || !valid}
          onClick={async () => {
            if (busy || !checked || !valid) return;
            setBusy("saving");
            try {
              if (await command?.("contract-publish", { terms })) {
                toast("Đã phát hành mẫu mới.");
                setText("");
                if (fileInput.current) fileInput.current.value = "";
                confirmRead(false);
              }
            } catch {
              toast("Chưa thể phát hành mẫu. Vui lòng thử lại.", "bad");
            } finally {
              setBusy(null);
            }
          }}
        >
          {busy === "saving" ? "Đang phát hành…" : "Phát hành mẫu"}
        </button>
      </details>
    </Panel>
  );
}
