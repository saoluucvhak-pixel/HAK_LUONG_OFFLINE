"use strict";
// HẠ TẦNG KIỂM THỬ (v2.1.55): hộp Thông báo / Xác nhận TRONG app (lớp #uiask, hàm uiNotice/uiConfirm)
// thay cho alert()/confirm() của trình duyệt. Để mọi kịch bản E2E đang nghe w.on("dialog", ...) vẫn đọc được
// nội dung và trả lời như trước, file này phát lại mỗi hộp hỏi trong app thành một sự kiện "dialog":
//   d.type()    "alert" (thông báo) | "confirm" (hỏi Có/Không)
//   d.message() nội dung hộp
//   d.accept()  bấm nút THẬT "Đóng"/"Đồng ý" trong hộp;  d.dismiss() bấm nút THẬT "Hủy" (thông báo: "Đóng")
// Không gọi thẳng hàm của app: kịch bản vẫn đi qua giao diện như người dùng.
// Dùng: require("./ui-dialogs.cjs") ở đầu kịch bản (trước khi mở app). Mọi cửa sổ Electron mở sau đó tự có cầu nối.
// Kịch bản muốn TỰ bấm trong hộp (kiểm nút, đọc chữ trước khi bấm): đặt w.__uiAskManual = true, xong đặt lại false.
// Không có ai nghe "dialog" thì hộp được để nguyên cho kịch bản tự xử lý.
const pw = require(process.env.PLAYWRIGHT_MODULE || "playwright");

function installInPage() {
  if (window.__hakE2eUiAskObs) return;
  let seq = 0;
  const scan = () => {
    document.querySelectorAll("#uiask .uiask-item:not([data-e2e-ask])").forEach((it) => {
      const id = String(++seq);
      it.setAttribute("data-e2e-ask", id);
      const type = it.getAttribute("data-ui-ask") === "confirm" ? "confirm" : "alert";
      const box = it.querySelector("[data-ui-confirm],[data-ui-notice]") || it;
      if (typeof window.__hakE2eUiAsk === "function") window.__hakE2eUiAsk(id, type, box.textContent || "").catch(() => {});
    });
  };
  window.__hakE2eUiAskObs = new MutationObserver(scan);
  // Kịch bản khởi tạo có thể chạy khi trang chưa có <html> (document.documentElement = null, gặp trên Windows CI):
  // theo dõi chính document — luôn là một Node — để không ném lỗi và vẫn bắt được #uiask thêm về sau.
  window.__hakE2eUiAskObs.observe(document, { childList: true, subtree: true });
  scan();
}

function bridge(page) {
  if (!page || page.__hakUiAskBridge) return page && page.__hakUiAskBridge;
  page.__hakUiAskBridge = (async () => {
    await page.exposeBinding("__hakE2eUiAsk", (_src, id, type, message) => {
      if (page.__uiAskManual || !page.listenerCount("dialog")) return;
      let done = false;
      const press = (sel) => {
        if (done) return Promise.resolve();
        done = true;
        return page.evaluate(([askId, s]) => {
          const it = document.querySelector('#uiask .uiask-item[data-e2e-ask="' + askId + '"]');
          const b = it && (it.querySelector(s) || it.querySelector("[data-ui-ask-ok]"));
          if (b) b.click();
        }, [id, sel]).catch(() => {});
      };
      page.emit("dialog", { type: () => type, message: () => message, defaultValue: () => "", page: () => page, accept: () => press("[data-ui-ask-ok]"), dismiss: () => press("[data-ui-ask-cancel]") });
    });
    await page.addInitScript(installInPage);
    await page.evaluate(installInPage).catch(() => {});
  })().catch(() => {});
  return page.__hakUiAskBridge;
}

const E = pw._electron;
if (E && !E.__hakUiAskPatched) {
  E.__hakUiAskPatched = true;
  const launch = E.launch.bind(E);
  E.launch = async (...args) => {
    const app = await launch(...args);
    app.on("window", (p) => { bridge(p); });
    for (const p of app.windows()) bridge(p);
    const first = app.firstWindow.bind(app);
    app.firstWindow = async (...a) => { const p = await first(...a); await bridge(p); return p; };
    return app;
  };
}

module.exports = { bridge, installInPage };
