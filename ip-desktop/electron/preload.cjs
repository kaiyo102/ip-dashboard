const { contextBridge } = require("electron");

contextBridge.exposeInMainWorld("desktopAPI", {
  getAppInfo: () => ({
    name: "IP Desktop Dashboard",
    platform: process.platform,
    version: "1.0.0"
  })
});