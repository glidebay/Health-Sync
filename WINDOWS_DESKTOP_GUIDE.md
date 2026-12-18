# HealthSync Windows Desktop Application (Electron) — Reference Guide

The Windows Desktop App integration is **implemented and preserved** in the codebase, and its public download links on the `website/` are currently hidden until you are ready to distribute the `.exe`.

---

## 1. Architecture & Files

| File | Purpose |
| :--- | :--- |
| [electron/main.js](file:///c:/Users/prave/health_sync/electron/main.js) | Electron main process: hardened `BrowserWindow` (`contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`), single-instance lock, clinic-locked startup URL, silent Rx printing IPC (`healthsync:print-silent`), printer listing, and security headers. |
| [electron/preload.js](file:///c:/Users/prave/health_sync/electron/preload.js) | Exposes `window.healthsyncDesktop` (`getConfig`, `getPrinters`, `printSilent`) safely via `contextBridge`. |
| [electron/clinic-desktop.json](file:///c:/Users/prave/health_sync/electron/clinic-desktop.json) | Per-clinic preset configuration baked into the Windows build. |
| [lib/desktopBridge.ts](file:///c:/Users/prave/health_sync/lib/desktopBridge.ts) | Frontend helper (`isDesktopApp()`, `getDesktopConfig()`, `silentPrint()`). Automatically no-ops in normal web browsers. |
| [components/modals/PrescriptionPrintModal.tsx](file:///c:/Users/prave/health_sync/components/modals/PrescriptionPrintModal.tsx) | Uses `silentPrint()` when running inside Electron; falls back to browser print dialog on web. |
| [components/views/GatewayScreen.tsx](file:///c:/Users/prave/health_sync/components/views/GatewayScreen.tsx) | Reads `getDesktopConfig()` in Electron to lock startup to the clinic's `clinicSlug`. |
| [package.json](file:///c:/Users/prave/health_sync/package.json) | Contains `electron:dev`, `electron:build`, and `build` (NSIS x64) configuration. |

---

## 2. Clinic Pre-Configuration (`electron/clinic-desktop.json`)

Before building for a specific clinic (e.g. Aster Prime Clinic or Bharath Medguru), set `clinicSlug` in `electron/clinic-desktop.json`:

```json
{
  "appUrl": "https://healthsync-amber.vercel.app",
  "clinicSlug": "aster-prime-clinic",
  "silentPrint": true,
  "printerName": ""
}
```

- `clinicSlug`: Locks the desktop app to that clinic's gateway so staff only pick their branch and sign in.
- `silentPrint`: `true` prints prescriptions directly to the default (or named) thermal/A4 printer without showing a Windows print dialog.

---

## 3. Commands (Run from `c:\Users\prave\health_sync`)

- **Run desktop app in dev mode** (with Next.js running on `localhost:3000`):
  ```powershell
  npm run electron:dev
  ```

- **Build Windows `.exe` installer** (outputs to `dist-desktop\HealthSync Setup 0.1.0.exe`):
  ```powershell
  npm run electron:build
  ```

- **Publish `.exe` to the marketing website** (local testing; git-ignored because >100 MB):
  ```powershell
  Copy-Item "dist-desktop\HealthSync Setup 0.1.0.exe" "website\public\downloads\HealthSync-Setup-0.1.0.exe" -Force
  ```
  For production (Vercel), upload the `.exe` to GitHub Releases / CDN and set `NEXT_PUBLIC_WINDOWS_DOWNLOAD_URL` in `website/.env.local`.

---

## 4. How to Re-Enable Windows App Links on `website/`

Search for `WINDOWS_APP_HIDDEN` in `website/` and uncomment the blocks in:
1. `website/app/page.tsx` — `<DownloadCallToAction />` section
2. `website/src/sections/hero-and-recorder/App.jsx` — Navbar `Download` button, Hero CTA, `productItems`, and Demo completion CTA
3. `website/src/sections/final-upgrade-call-to-action/App.jsx` — Bottom `Download Windows App (.exe)` CTA
