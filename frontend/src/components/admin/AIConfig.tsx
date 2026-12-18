"use client";
import { useEffect, useState, type FormEvent } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useScope, str } from "../shared/helpers";
import { Panel, Select, Textarea, Notice, FormActions, FormPopup, Button, Pill } from "../shared/UI";
import { tnDriveApi } from "@/lib/api";

const FAQ_DELIMITER = "\n---GUEST_FAQ_JSON---\n";

type GuestTopic = { question: string; answer: string };

const DEFAULT_GUEST_TOPICS: GuestTopic[] = [
  {
    question: "Bảng giá xe 5 chỗ và 7 chỗ hiện có?",
    answer:
      "TN DRIVE có các dòng xe 5 chỗ và 7 chỗ đời mới. Vào mục 'Tìm xe' để xem giá chi tiết từng xe theo ngày.",
  },
  {
    question: "Đặt cọc bao nhiêu phần trăm khi thuê xe?",
    answer: "Khách hàng thanh toán trước tiền cọc để giữ chỗ, phần còn lại thanh toán khi nhận xe tại chi nhánh.",
  },
  {
    question: "Cần chuẩn bị giấy tờ gì để thuê xe?",
    answer:
      "Bạn cần CCCD (12 số) và GPLX còn hiệu lực, tải lên mục Hồ sơ & KYC để chi nhánh duyệt trước khi nhận xe.",
  },
];

function splitPrompt(raw: string): { systemPrompt: string; guestTopics: GuestTopic[] } {
  const idx = raw.indexOf(FAQ_DELIMITER);
  if (idx < 0) return { systemPrompt: raw, guestTopics: DEFAULT_GUEST_TOPICS };
  const systemPrompt = raw.slice(0, idx);
  try {
    const parsed = JSON.parse(raw.slice(idx + FAQ_DELIMITER.length));
    if (Array.isArray(parsed) && parsed.length > 0) {
      return { systemPrompt, guestTopics: parsed };
    }
  } catch {}
  return { systemPrompt, guestTopics: DEFAULT_GUEST_TOPICS };
}

export function AIConfig() {
  const { db, mutate, toast } = useScope("admin");
  const parsed = splitPrompt(db.ai.prompt || "");
  const [topics, setTopics] = useState<GuestTopic[]>(parsed.guestTopics);
  const [geminiReady, setGeminiReady] = useState<boolean | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setTopics(splitPrompt(db.ai.prompt || "").guestTopics);
  }, [db.ai.prompt]);

  useEffect(() => {
    tnDriveApi
      .publicChatConfig()
      .then((cfg) => setGeminiReady(cfg.geminiConfigured))
      .catch(() => setGeminiReady(false));
  }, []);

  function updateTopic(index: number, field: keyof GuestTopic, value: string) {
    setTopics((prev) => prev.map((item, i) => (i === index ? { ...item, [field]: value } : item)));
  }

  function addTopic() {
    setTopics((prev) => [...prev, { question: "", answer: "" }]);
  }

  function removeTopic(index: number) {
    setTopics((prev) => prev.filter((_, i) => i !== index));
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const model = str(f, "model");
    const systemPrompt = str(f, "prompt");
    const enabled = f.get("enabled") === "on";

    if (systemPrompt.length < 30) {
      toast("System Prompt chuyên sâu cần nội dung đủ rõ (tối thiểu 30 ký tự).", "bad");
      return;
    }

    const cleanTopics = topics
      .map((t) => ({ question: t.question.trim(), answer: t.answer.trim() }))
      .filter((t) => t.question && t.answer);

    if (cleanTopics.length === 0) {
      toast("Cần ít nhất 1 câu hỏi & trả lời cơ bản cho khách vãng lai.", "bad");
      return;
    }

    const combinedPrompt = `${systemPrompt}${FAQ_DELIMITER}${JSON.stringify(cleanTopics)}`;
    if (!(await mutate((d) => ({ ...d, ai: { model, prompt: combinedPrompt, enabled } })))) return;
    toast("Đã lưu cấu hình Gemini & kịch bản Chatbot.");
    setOpen(false);
  }

  const activeModel = db.ai.model === "gemini-demo" ? "gemini-2.5-flash" : db.ai.model;

  return (
    <div className="content-grid">
      <Panel
        title="Kịch bản tư vấn & Phân quyền Chatbot"
        action={
          <FormPopup
            inline
            open={open}
            onOpenChange={setOpen}
            title="Cấu hình trợ lý AI Gemini"
            trigger="Sửa cấu hình Chatbot"
          >
            <form onSubmit={submit} noValidate>
              <Select
                name="model"
                label="Model AI (áp dụng khi khách đã đăng nhập)"
                defaultValue={activeModel}
                options={[
                  { value: "gemini-2.5-flash", label: "Gemini 2.5 Flash (Nhanh, khuyên dùng)" },
                  { value: "gemini-2.5-pro", label: "Gemini 2.5 Pro (Phân tích chuyên sâu)" },
                  { value: "rule-based", label: "Chỉ trả lời theo từ khóa (Không dùng Gemini)" },
                ]}
              />
              <Textarea
                name="prompt"
                label="System Prompt chuyên sâu (dành cho khách đã đăng nhập)"
                required
                defaultValue={parsed.systemPrompt}
              />

              <div style={{ margin: "14px 0" }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: 8,
                  }}
                >
                  <b style={{ fontSize: 13, color: "#243c58" }}>
                    Câu trò chuyện cơ bản cho khách vãng lai ({topics.length})
                  </b>
                  <Button type="button" secondary onClick={addTopic}>
                    <Plus size={15} /> Thêm câu hỏi cơ bản
                  </Button>
                </div>
                {topics.map((t, idx) => (
                  <div
                    key={idx}
                    style={{
                      border: "1px solid #dfe7f0",
                      borderRadius: 8,
                      padding: 12,
                      marginBottom: 10,
                      background: "#f9fbfd",
                    }}
                  >
                    <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
                      <input
                        value={t.question}
                        onChange={(e) => updateTopic(idx, "question", e.target.value)}
                        placeholder="Câu hỏi cơ bản (VD: Đặt cọc bao nhiêu phần trăm?)"
                        style={{
                          flex: 1,
                          height: 38,
                          border: "1px solid #dce5ef",
                          borderRadius: 6,
                          padding: "0 10px",
                          background: "#fff",
                        }}
                      />
                      <button
                        type="button"
                        className="action-icon danger"
                        title="Xóa câu hỏi"
                        onClick={() => removeTopic(idx)}
                        disabled={topics.length <= 1}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                    <textarea
                      value={t.answer}
                      onChange={(e) => updateTopic(idx, "answer", e.target.value)}
                      placeholder="Câu trả lời cơ bản hiển thị cho khách vãng lai..."
                      style={{
                        width: "100%",
                        minHeight: 64,
                        border: "1px solid #dce5ef",
                        borderRadius: 6,
                        padding: 10,
                        background: "#fff",
                      }}
                    />
                  </div>
                ))}
              </div>

              <label className="check-field">
                <input name="enabled" type="checkbox" defaultChecked={db.ai.enabled} /> Bật chatbot khách hàng
              </label>
              <FormActions label="Lưu cấu hình" />
            </form>
          </FormPopup>
        }
      >
        <div className="spec-grid">
          <div>
            <span>Model AI hiện tại</span>
            <b>{activeModel}</b>
          </div>
          <div>
            <span>Kịch bản khách vãng lai</span>
            <b>{parsed.guestTopics.length} câu hỏi mẫu</b>
          </div>
        </div>
        <div style={{ marginTop: 12 }}>
          <small className="block-muted" style={{ marginBottom: 4 }}>
            System Prompt đang áp dụng:
          </small>
          <p style={{ margin: 0, fontSize: 13 }}>{parsed.systemPrompt || "Chưa thiết lập"}</p>
        </div>
      </Panel>

      <Panel title="Trạng thái kết nối & Phân quyền">
        <div className="status-row">
          <span>Trạng thái Chatbot:</span>
          <Pill tone={db.ai.enabled ? "green" : "red"}>{db.ai.enabled ? "Đang bật" : "Đang tắt"}</Pill>
        </div>
        <div className="status-row">
          <span>API Key Gemini trên Backend:</span>
          <Pill tone={geminiReady ? "green" : "orange"}>
            {geminiReady === null
              ? "Đang kiểm tra..."
              : geminiReady
                ? "Đã kết nối Gemini"
                : "Chưa cấu hình GEMINI_API_KEY"}
          </Pill>
        </div>
        <Notice>
          <b>Khách vãng lai (chưa đăng nhập):</b> Chỉ sử dụng các câu hỏi cơ bản lấy từ Backend (bảng giá, chi
          nhánh, thủ tục). Nếu hỏi chuyên sâu, hệ thống yêu cầu đăng nhập.
        </Notice>
        <Notice type="success">
          <b>Khách đã đăng nhập:</b> Kết nối trực tiếp model <b>{activeModel}</b> kèm dữ liệu hồ sơ KYC, đơn thuê,
          xe trống và voucher thực tế.
        </Notice>
      </Panel>
    </div>
  );
}
