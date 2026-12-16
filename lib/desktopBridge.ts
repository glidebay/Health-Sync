export interface DesktopConfig {
  clinicSlug: string;
  clinicId?: string;
  defaultPrinter: string;
  silentPrint: boolean;
}

export interface DesktopPrinterInfo {
  name: string;
  displayName?: string;
  isDefault?: boolean;
}

interface HealthSyncDesktopBridge {
  isDesktop?: boolean;
  platform?: string;
  getConfig?: () => Promise<DesktopConfig>;
  getPrinters?: () => Promise<DesktopPrinterInfo[]>;
  printSilent?: (options?: { deviceName?: string; silent?: boolean }) => Promise<{
    success: boolean;
    reason?: string | null;
  }>;
}

declare global {
  interface Window {
    healthsyncDesktop?: HealthSyncDesktopBridge;
  }
}

export function isDesktopApp(): boolean {
  return typeof window !== 'undefined' && Boolean(window.healthsyncDesktop?.isDesktop);
}

export async function getDesktopConfig(): Promise<DesktopConfig | null> {
  if (!isDesktopApp() || !window.healthsyncDesktop?.getConfig) return null;
  try {
    return await window.healthsyncDesktop.getConfig();
  } catch {
    return null;
  }
}

export async function getDesktopPrinters(): Promise<DesktopPrinterInfo[]> {
  if (!isDesktopApp() || !window.healthsyncDesktop?.getPrinters) return [];
  try {
    return await window.healthsyncDesktop.getPrinters();
  } catch {
    return [];
  }
}

export async function printDocument(options?: {
  deviceName?: string;
  silent?: boolean;
}): Promise<boolean> {
  if (isDesktopApp() && window.healthsyncDesktop?.printSilent) {
    try {
      const res = await window.healthsyncDesktop.printSilent(options);
      if (res?.success) return true;
    } catch {
      // fall back to standard browser print
    }
  }

  if (typeof window !== 'undefined' && typeof window.print === 'function') {
    window.print();
    return true;
  }
  return false;
}
