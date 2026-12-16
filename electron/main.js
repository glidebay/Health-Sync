const { app, BrowserWindow, ipcMain, Menu, shell, session } = require('electron');
const path = require('path');
const fs = require('fs');

// Prevent multiple instances on clinic laptops
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
}

let mainWindow = null;

function loadDesktopConfig() {
  const bundledPath = path.join(__dirname, 'clinic-desktop.json');
  const userConfigPath = path.join(app.getPath('userData'), 'clinic-desktop.json');

  let cfg = {
    appUrl: 'https://healthsync-amber.vercel.app',
    clinicSlug: '',
    clinicId: '',
    defaultPrinter: '',
    silentPrint: true,
  };

  try {
    if (fs.existsSync(bundledPath)) {
      cfg = { ...cfg, ...JSON.parse(fs.readFileSync(bundledPath, 'utf8')) };
    }
  } catch (err) {
    console.warn('Could not read bundled clinic-desktop.json:', err.message);
  }

  // Allow per-laptop override in AppData without rebuilding the installer
  try {
    if (fs.existsSync(userConfigPath)) {
      cfg = { ...cfg, ...JSON.parse(fs.readFileSync(userConfigPath, 'utf8')) };
    }
  } catch (err) {
    console.warn('Could not read userData clinic-desktop.json:', err.message);
  }

  if (process.env.HEALTHSYNC_APP_URL) cfg.appUrl = process.env.HEALTHSYNC_APP_URL.trim();
  if (process.env.HEALTHSYNC_CLINIC_SLUG) cfg.clinicSlug = process.env.HEALTHSYNC_CLINIC_SLUG.trim();
  if (process.env.HEALTHSYNC_CLINIC_ID) cfg.clinicId = process.env.HEALTHSYNC_CLINIC_ID.trim();

  const clinicArg = process.argv.find((a) => a.startsWith('--clinic='));
  if (clinicArg) {
    cfg.clinicSlug = clinicArg.slice('--clinic='.length).trim();
  }
  const clinicIdArg = process.argv.find((a) => a.startsWith('--clinic-id='));
  if (clinicIdArg) {
    cfg.clinicId = clinicIdArg.slice('--clinic-id='.length).trim();
  }

  return cfg;
}

function buildTargetUrl(cfg) {
  return (cfg.appUrl || 'https://healthsync-amber.vercel.app').replace(/\/+$/, '');
}

function isAllowedAppOrigin(targetUrl, appOrigin) {
  try {
    const parsed = new URL(targetUrl);
    return parsed.origin === appOrigin;
  } catch {
    return false;
  }
}

function isAllowedExternalUrl(targetUrl) {
  try {
    const parsed = new URL(targetUrl);
    return (
      (parsed.protocol === 'https:' &&
        (parsed.hostname === 'wa.me' ||
          parsed.hostname.endsWith('.whatsapp.com') ||
          parsed.hostname.endsWith('.google.com'))) ||
      parsed.protocol === 'tel:'
    );
  } catch {
    return false;
  }
}

function createWindow() {
  const cfg = loadDesktopConfig();
  const targetUrl = buildTargetUrl(cfg);
  const appOrigin = new URL(targetUrl).origin;

  // Hide default Electron menu bar for clean clinic kiosk experience
  Menu.setApplicationMenu(null);

  // Deny unnecessary hardware/location permissions by default
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    const allowed = new Set(['notifications', 'clipboard-sanitized-write']);
    callback(allowed.has(permission));
  });

  mainWindow = new BrowserWindow({
    width: 1366,
    height: 840,
    minWidth: 1024,
    minHeight: 700,
    title: 'HealthSync',
    icon: path.join(__dirname, '..', 'public', 'images', 'healthsync-logo.png'),
    backgroundColor: '#F8F9FB',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      devTools: !app.isPackaged,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.maximize();
    mainWindow.show();
  });

  // Restrict external popups (only WhatsApp share / Google Maps / tel allowed)
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedAppOrigin(url, appOrigin)) {
      return { action: 'allow' };
    }
    if (isAllowedExternalUrl(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  // Prevent navigating the main app frame to arbitrary external sites
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!isAllowedAppOrigin(url, appOrigin)) {
      event.preventDefault();
      if (isAllowedExternalUrl(url)) {
        shell.openExternal(url);
      }
    }
  });

  // Clean offline retry screen if clinic Wi-Fi is temporarily down
  mainWindow.webContents.on('did-fail-load', (_event, errorCode, _desc, validatedURL) => {
    if (errorCode === -3) return; // ignore aborted navigations
    const retryUrl = validatedURL || targetUrl;
    const html = `<!doctype html><html><body style="font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;background:#F8F9FB;color:#0F172A;">
      <div style="text-align:center;max-width:420px;padding:32px;background:#fff;border:1px solid #ECEEF2;border-radius:20px;">
        <h2 style="margin:0 0 8px;">Connection Unavailable</h2>
        <p style="margin:0 0 20px;color:#64748B;font-size:14px;">HealthSync could not reach the clinic server. Check your internet connection and try again.</p>
        <button onclick="window.location.href='${retryUrl.replace(/'/g, '')}'" style="background:#2563EB;color:#fff;border:none;padding:10px 22px;border-radius:999px;font-weight:600;cursor:pointer;">Retry Connection</button>
      </div></body></html>`;
    mainWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
  });

  mainWindow.loadURL(targetUrl);
}

// IPC handlers for silent printing & printer discovery
ipcMain.handle('desktop:get-config', () => {
  const cfg = loadDesktopConfig();
  return {
    clinicSlug: cfg.clinicSlug || '',
    clinicId: cfg.clinicId || '',
    defaultPrinter: cfg.defaultPrinter || '',
    silentPrint: Boolean(cfg.silentPrint),
  };
});

ipcMain.handle('desktop:get-printers', async () => {
  if (!mainWindow) return [];
  try {
    return await mainWindow.webContents.getPrintersAsync();
  } catch {
    return [];
  }
});

ipcMain.handle('desktop:print', async (_event, options = {}) => {
  if (!mainWindow) return { success: false, reason: 'No active window' };
  const cfg = loadDesktopConfig();
  const useSilent = options.silent !== undefined ? Boolean(options.silent) : Boolean(cfg.silentPrint);
  const deviceName = (options.deviceName || cfg.defaultPrinter || '').trim() || undefined;

  return new Promise((resolve) => {
    mainWindow.webContents.print(
      {
        silent: useSilent,
        printBackground: true,
        deviceName,
      },
      (success, failureReason) => {
        resolve({ success, reason: failureReason || null });
      }
    );
  });
});

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
