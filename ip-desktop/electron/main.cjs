const { app, BrowserWindow, ipcMain } = require("electron");
const { autoUpdater } = require("electron-updater");
const path = require("path");

const isDev = !app.isPackaged;
let mainWindow;
let updateStatus = { state: "idle" };
let updateCheck;

function publishUpdateStatus(status) {
  updateStatus = status;
  mainWindow?.webContents.send("updates:status", status);
}

function canUpdate() {
  return app.isPackaged && !process.env.PORTABLE_EXECUTABLE_DIR;
}

autoUpdater.autoDownload = false;
autoUpdater.autoInstallOnAppQuit = false;

autoUpdater.on("checking-for-update", () => {
  publishUpdateStatus({ state: "checking" });
});

autoUpdater.on("update-available", (info) => {
  publishUpdateStatus({ state: "available", version: info.version });
});

autoUpdater.on("update-not-available", () => {
  publishUpdateStatus({ state: "none" });
});

autoUpdater.on("download-progress", (progress) => {
  publishUpdateStatus({
    state: "downloading",
    version: updateStatus.version,
    percent: Math.round(progress.percent),
  });
});

autoUpdater.on("update-downloaded", (info) => {
  publishUpdateStatus({ state: "downloaded", version: info.version });
});

autoUpdater.on("error", (error) => {
  console.error("Update error:", error);
  publishUpdateStatus({ state: "error", message: error.message });
});

ipcMain.handle("app:get-info", () => ({
  name: "IP Desktop Dashboard",
  platform: process.platform,
  version: app.getVersion(),
}));

ipcMain.handle("updates:check", async () => {
  if (!canUpdate()) return { state: "unsupported" };
  if (updateCheck) return updateCheck;

  updateCheck = autoUpdater
    .checkForUpdates()
    .then(() => updateStatus)
    .catch((error) => {
      publishUpdateStatus({ state: "error", message: error.message });
      throw error;
    })
    .finally(() => {
      updateCheck = null;
    });

  return updateCheck;
});

ipcMain.handle("updates:download", async () => {
  if (!canUpdate() || updateStatus.state !== "available") {
    throw new Error("Không có bản cập nhật khả dụng để tải.");
  }

  try {
    await autoUpdater.downloadUpdate();
    return updateStatus;
  } catch (error) {
    publishUpdateStatus({ state: "error", message: error.message });
    throw error;
  }
});

ipcMain.handle("updates:install", () => {
  if (!canUpdate() || updateStatus.state !== "downloaded") {
    throw new Error("Bản cập nhật chưa được tải xong.");
  }
  autoUpdater.quitAndInstall();
});

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    icon: path.join(__dirname, '../build/logo.ico'),

    title: "IP Desktop Dashboard",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  if (isDev) {
    mainWindow.loadURL("http://localhost:5173");
  } else {
    mainWindow.loadFile(
      path.join(__dirname, "../dist/index.html")
    );
  }

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
