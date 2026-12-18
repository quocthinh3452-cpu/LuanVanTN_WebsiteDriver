"use client";
import Link from "next/link";
import { useState, useEffect, useRef } from "react";
import { ArrowRight, Send, MessageCircle, LogIn, Sparkles, RotateCcw } from "lucide-react";
import { useStore } from "../shared/Store";
import { Heading, Panel, Pill, Notice } from "../shared/UI";
import { apiFetch, tnDriveApi } from "@/lib/api";

type ChatMessage = {
  who: "bot" | "me";
  message: string;
  requireLogin?: boolean;
};

const LOGGED_IN_SUGGESTIONS = [
  "Kiểm tra trạng thái hồ sơ KYC và đơn thuê gần nhất của tôi",
  "Tư vấn chọn xe 7 chỗ phù hợp đi gia đình 3 ngày và mã voucher tốt nhất",
  "Tính dự kiến tiền cọc và quy định phạt nguội sau khi trả xe",
  "Chi nhánh nào đang có xe sẵn sàng giá dưới 1 triệu/ngày?",
];

export function Chat() {
  const { session, authHeader } = useStore();
  const isLoggedIn = Boolean(session && authHeader);
  const active = useRef<AbortController | null>(null);
  const last = useRef({ question: "", at: 0 });
  const bottomRef = useRef<HTMLDivElement>(null);

  const welcomeMessage = (loggedIn: boolean): ChatMessage => ({
    who: "bot",
    message: loggedIn
      ? "Xin chào! Mình là trợ lý AI Gemini của TN DRIVE. Mình có thể tư vấn chuyên sâu dòng xe, kiểm tra trạng thái KYC, đơn thuê và ưu đãi phù hợp cho tài khoản của bạn."
      : "Xin chào! Bạn đang ở chế độ Khách vãng lai. Mình có thể hỗ trợ các câu hỏi cơ bản về bảng giá xe, chi nhánh và thủ tục. Đăng nhập để mở khóa tư vấn chuyên sâu cùng Gemini AI.",
  });

  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [guestTopics, setGuestTopics] = useState<string[]>([
    "Bảng giá xe 5 chỗ và 7 chỗ hiện có?",
    "Địa chỉ các chi nhánh TN DRIVE ở đâu?",
    "Đặt cọc bao nhiêu phần trăm khi thuê xe?",
    "Cần chuẩn bị giấy tờ gì để thuê xe?",
  ]);
  const [messages, setMessages] = useState<ChatMessage[]>(() => [welcomeMessage(isLoggedIn)]);

  useEffect(() => {
    setMessages([welcomeMessage(isLoggedIn)]);
    setText("");
    setSending(false);
    last.current = { question: "", at: 0 };
    return () => {
      active.current?.abort();
      active.current = null;
    };
  }, [session?.personId, isLoggedIn]);
  useEffect(() => {
    tnDriveApi
      .publicChatConfig()
      .then((cfg) => {
        if (Array.isArray(cfg.guestTopics) && cfg.guestTopics.length > 0) {
          setGuestTopics(cfg.guestTopics.map((t) => t.question));
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  async function send(q = text) {
    const query = q.trim();
    if (!query || sending || active.current) return;
    const key = query.toLowerCase().replace(/\s+/g, " ");
    const now = Date.now();
    function hint(message: string) {
      setMessages((prev) =>
        prev[prev.length - 1]?.message === message ? prev : [...prev, { who: "bot", message }],
      );
    }
    if (query.length > 500) return hint("Bạn rút gọn câu hỏi trong 500 ký tự giúp mình nhé.");
    if (
      !/[\p{L}\p{N}]/u.test(key) ||
      /(\p{L})\1{5,}/u.test(key) ||
      /(?:^| )(\S+)(?: +\1){3,}(?: |$)/u.test(key)
    ) {
      setText("");
      return hint("Mình chưa hiểu câu hỏi. Bạn thử hỏi về giá thuê xe, tiền cọc hoặc thủ tục nhận xe nhé.");
    }
    if (last.current.question === key && now - last.current.at < 3000)
      return hint("Bạn vừa gửi câu hỏi này. Hãy chờ một chút trước khi gửi lại nhé.");
    last.current = { question: key, at: now };
    const controller = new AbortController();
    active.current = controller;
    const timer = window.setTimeout(() => controller.abort(), 13000);
    setMessages((prev) => [...prev, { who: "me", message: query }]);
    setText("");
    setSending(true);
    try {
      const history = messages
        .slice(1)
        .slice(-6)
        .map((m) => ({
          role: m.who === "me" ? "user" : "bot",
          text: m.message,
        }));
      const member = isLoggedIn && authHeader;
      const res = await apiFetch<{ reply: string; requireLogin?: boolean }>(
        member ? "/api/customer/chat" : "/api/public/chat",
        {
          method: "POST",
          ...(member ? { authHeader: member } : {}),
          signal: controller.signal,
          body: JSON.stringify(member ? { message: query, history } : { message: query }),
        },
      );
      if (active.current !== controller) return;
      if (typeof res?.reply !== "string" || !res.reply.trim()) throw new Error();
      setMessages((prev) => [
        ...prev,
        { who: "bot", message: res.reply.trim(), requireLogin: res.requireLogin },
      ]);
    } catch {
      if (active.current !== controller) return;
      last.current = { question: "", at: 0 };
      setText(query);
      hint(
        controller.signal.aborted
          ? "Mình chưa nhận được phản hồi kịp lúc. Câu hỏi vẫn ở ô nhập, bạn có thể gửi lại nhé."
          : "Mình chưa kết nối được với TN DRIVE. Bạn thử gửi lại sau một lát hoặc vào mục Thuê xe để xem xe nhé.",
      );
    } finally {
      window.clearTimeout(timer);
      if (active.current === controller) {
        active.current = null;
        setSending(false);
      }
    }
  }

  const suggestions = isLoggedIn ? LOGGED_IN_SUGGESTIONS : guestTopics;

  return (
    <div className="container public-page">
      <Heading
        eyebrow="HỖ TRỢ KHÁCH HÀNG"
        title="Trợ lý tư vấn TN DRIVE"
        desc={
          isLoggedIn
            ? "Chế độ thành viên: Trợ lý Gemini kết nối dữ liệu hồ sơ, đơn thuê và đội xe theo thời gian thực."
            : "Chế độ khách vãng lai: Hỗ trợ hỏi đáp cơ bản từ dữ liệu hệ thống. Đăng nhập để tư vấn chuyên sâu."
        }
        actions={
          isLoggedIn ? (
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <Link className="btn btn-secondary" href="/customer/don-thue">
                Đơn thuê của tôi
              </Link>
              <Link className="btn" href="/customer/tim-xe">
                Tìm xe ngay
              </Link>
            </div>
          ) : (
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <Link className="btn btn-secondary" href="/customer/tim-xe">
                Tìm xe ngay
              </Link>
              <Link className="btn" href="/customer/dang-nhap">
                <LogIn size={16} /> Đăng nhập
              </Link>
            </div>
          )
        }
      />
      <div className="content-grid">
        <Panel className="chat-panel">
          <div className="chat-head">
            <MessageCircle size={20} />
            <b>TN DRIVE Assistant</b>
            {isLoggedIn ? (
              <Pill tone="green">
                <Sparkles size={12} style={{ marginRight: 4 }} /> Gemini AI Chuyên sâu
              </Pill>
            ) : (
              <Pill tone="orange">Khách vãng lai · Cơ bản</Pill>
            )}
            <button
              type="button"
              className="action-icon"
              title="Làm mới cuộc trò chuyện"
              aria-label="Làm mới cuộc trò chuyện"
              disabled={sending}
              style={{ marginLeft: "auto" }}
              onClick={() => {
                setMessages([welcomeMessage(isLoggedIn)]);
                setText("");
                last.current = { question: "", at: 0 };
              }}
            >
              <RotateCcw size={16} />
            </button>
          </div>
          <div className="chat-messages" role="log" aria-live="polite">
            {messages.map((m, i) => (
              <div key={i} className={"chat-bubble " + m.who} style={{ whiteSpace: "pre-line" }}>
                <div>{m.message}</div>
                {m.requireLogin && !isLoggedIn && (
                  <div style={{ marginTop: 10 }}>
                    <Link className="btn" href="/customer/dang-nhap">
                      <LogIn size={16} /> Đăng nhập để tư vấn chuyên sâu
                    </Link>
                  </div>
                )}
              </div>
            ))}
            {sending && (
              <div className="chat-bubble bot">
                {isLoggedIn
                  ? "Gemini đang phân tích dữ liệu và soạn câu trả lời..."
                  : "Đang tra cứu thông tin cơ bản..."}
              </div>
            )}
            <div ref={bottomRef} />
          </div>
          <form
            className="chat-input"
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
          >
            <input
              aria-label="Câu hỏi về thuê xe"
              maxLength={500}
              value={text}
              onChange={(e) => setText(e.target.value)}
              disabled={sending}
              placeholder={
                isLoggedIn
                  ? "Hỏi Gemini về xe trống, hồ sơ KYC, đơn thuê, voucher..."
                  : "Chọn câu hỏi cơ bản bên phải hoặc hỏi về giá xe, chi nhánh..."
              }
            />
            <button aria-label="Gửi câu hỏi" className="btn" type="submit" disabled={sending || !text.trim()}>
              <Send size={17} />
            </button>
          </form>
        </Panel>

        <div>
          <Panel title={isLoggedIn ? "Gợi ý tư vấn chuyên sâu (Gemini)" : "Câu hỏi cơ bản (Khách vãng lai)"}>
            <div className="faq-buttons">
              {suggestions.map((x) => (
                <button key={x} type="button" onClick={() => send(x)} disabled={sending}>
                  <span>{x}</span>
                  <ArrowRight size={16} />
                </button>
              ))}
            </div>
          </Panel>
          {!isLoggedIn && (
            <Notice type="warning">
              Bạn chưa đăng nhập nên chatbot chỉ cung cấp các thông tin cơ bản.{" "}
              <Link href="/customer/dang-nhap" className="text-link">
                Đăng nhập ngay
              </Link>{" "}
              để được Gemini tư vấn chuyên sâu theo tài khoản.
            </Notice>
          )}
        </div>
      </div>
    </div>
  );
}
