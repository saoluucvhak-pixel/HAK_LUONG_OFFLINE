"use strict";
// Cầu nối tối thiểu cho cửa sổ kích hoạt (sandbox, contextIsolation). Không lộ khóa riêng: renderer chỉ thấy mã yêu cầu công khai.
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("hakLicense", {
  state: () => ipcRenderer.invoke("hak-license:state"),
  copy: (text) => ipcRenderer.invoke("hak-license:copy", text),
  renew: () => ipcRenderer.invoke("hak-license:renew"),
  activate: (response, fileBase64, confirm) => ipcRenderer.invoke("hak-license:activate", response, fileBase64, confirm === true),
  recovery: () => ipcRenderer.invoke("hak-license:recovery"),
  cancel: () => ipcRenderer.invoke("hak-license:cancel")
});
