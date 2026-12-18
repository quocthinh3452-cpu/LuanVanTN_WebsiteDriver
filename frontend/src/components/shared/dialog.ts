// Native focus trapping, with the application's own markup and styles.
function ask(text: string, kind: "confirm" | "reason" | "info") {
  return new Promise<string | null>((resolve) => {
    const modal = document.createElement("dialog");
    modal.className = "tn-question";
    const form = document.createElement("form");
    form.method = "dialog";
    const title = document.createElement("h3");
    title.textContent = kind === "info" ? "Thông báo" : "Xác nhận thao tác";
    const message = document.createElement("p");
    message.textContent = text;
    const input = document.createElement("textarea");
    input.required = true;
    input.maxLength = 255;
    input.setAttribute("aria-label", text);
    form.append(title, message);
    if (kind === "reason") form.append(input);
    const actions = document.createElement("div");
    actions.className = "row-actions";
    const cancel = document.createElement("button");
    cancel.className = "btn btn-secondary";
    cancel.type = "button";
    cancel.textContent = "Hủy";
    cancel.onclick = () => modal.close();
    const ok = document.createElement("button");
    ok.className = "btn";
    ok.value = "ok";
    ok.textContent = kind === "info" ? "Đã hiểu" : "Xác nhận";
    if (kind !== "info") actions.append(cancel);
    actions.append(ok);
    form.append(actions);
    modal.append(form);
    modal.onclose = () => {
      modal.remove();
      resolve(modal.returnValue === "ok" ? (kind === "reason" ? input.value.trim() : "ok") : null);
    };
    document.body.append(modal);
    modal.showModal();
  });
}
export const askConfirm = (s: string) => ask(s, "confirm");
export const askReason = (s: string) => ask(s, "reason");
export const inform = (s: string) => ask(s, "info");
