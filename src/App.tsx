import { useEffect, useMemo, useState } from 'react';
import { Download, Menu, Smartphone, Usb } from 'lucide-react';
import { ApkScaffoldView } from './components/ApkScaffoldView';
import { BootloaderView } from './components/BootloaderView';
import { ChecklistView } from './components/ChecklistView';
import { ConnectView } from './components/ConnectView';
import { OverviewView } from './components/OverviewView';
import { RootOptionsView } from './components/RootOptionsView';
import { SafeOptionsView } from './components/SafeOptionsView';
import { Sidebar } from './components/Sidebar';
import type { DeviceSpec, NavSection, UsbConnectionInfo } from './types/device';
import { buildMarkdownReport, runDeviceAnalysis } from './utils/analyzer';
import { mountAndroidViaWebUsb } from './utils/webusb';

const STORAGE_DEVICES_KEY = 'mountmaster.savedDevices.v1';
const STORAGE_CHECKLIST_KEY = 'mountmaster.checklists.v1';
const STORAGE_THEME_KEY = 'mountmaster.theme.v1';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const SECTION_LABELS: Record<NavSection, string> = {
  connect: 'Connect & Inspect',
  overview: 'Device Overview',
  bootloader: 'Bootloader Unlock',
  root: 'Rooting Options',
  safe: 'Safe Options & Risks',
  checklist: 'Checklist & Report',
  apk: 'Companion APK Guide',
};

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [savedDevices, setSavedDevices] = useState<DeviceSpec[]>(() =>
    loadJson<DeviceSpec[]>(STORAGE_DEVICES_KEY, [])
  );
  const [activeDeviceId, setActiveDeviceId] = useState<string>(() => {
    const list = loadJson<DeviceSpec[]>(STORAGE_DEVICES_KEY, []);
    return list[0]?.id ?? '';
  });
  const [checklists, setChecklists] = useState<Record<string, Record<string, boolean>>>(() =>
    loadJson<Record<string, Record<string, boolean>>>(STORAGE_CHECKLIST_KEY, {})
  );
  const [activeSection, setActiveSection] = useState<NavSection>('connect');
  const [lastUsbInfo, setLastUsbInfo] = useState<UsbConnectionInfo | undefined>(undefined);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [headerMessage, setHeaderMessage] = useState<string | null>(null);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);

  const [isDark, setIsDark] = useState<boolean>(() => {
    const saved = localStorage.getItem(STORAGE_THEME_KEY);
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
    return false;
  });

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
      localStorage.setItem(STORAGE_THEME_KEY, 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem(STORAGE_THEME_KEY, 'light');
    }
  }, [isDark]);

  useEffect(() => {
    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    const handleAppInstalled = () => {
      setIsInstalled(true);
      setInstallPrompt(null);
    };

    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_DEVICES_KEY, JSON.stringify(savedDevices.slice(0, 20)));
    } catch {
      // Ignore quota errors
    }
  }, [savedDevices]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CHECKLIST_KEY, JSON.stringify(checklists));
    } catch {
      // Ignore quota errors
    }
  }, [checklists]);

  const activeDevice = useMemo(
    () => savedDevices.find((d) => d.id === activeDeviceId) ?? null,
    [savedDevices, activeDeviceId]
  );

  const analysis = useMemo(
    () => (activeDevice ? runDeviceAnalysis(activeDevice) : null),
    [activeDevice]
  );

  const showToast = (msg: string) => {
    setHeaderMessage(msg);
    window.setTimeout(() => {
      setHeaderMessage((prev) => (prev === msg ? null : prev));
    }, 3600);
  };

  const handleInstallApp = async () => {
    if (!installPrompt) {
      showToast('Use your browser menu to choose “Install app” or “Add to Home Screen”.');
      return;
    }

    try {
      await installPrompt.prompt();
      const { outcome } = await installPrompt.userChoice;
      if (outcome === 'accepted') setIsInstalled(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to open the install prompt.';
      showToast(msg);
    } finally {
      setInstallPrompt(null);
    }
  };

  const handleAnalyzeDevice = (device: DeviceSpec) => {
    setSavedDevices((prev) => {
      const existing = prev.filter((item) => item.id !== device.id);
      return [device, ...existing].slice(0, 20);
    });
    setActiveDeviceId(device.id);
    setActiveSection('overview');
  };

  const handleUsbMounted = (usbInfo: UsbConnectionInfo, spec: DeviceSpec) => {
    setLastUsbInfo(usbInfo);
    handleAnalyzeDevice(spec);
    showToast(`Mounted ${usbInfo.productName} (${usbInfo.vendorIdHex}:${usbInfo.productIdHex})`);
  };

  const handleHeaderMountUsb = async () => {
    try {
      const { usbInfo, spec } = await mountAndroidViaWebUsb();
      handleUsbMounted(usbInfo, spec);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to mount USB device.';
      if (!/no device selected|cancelled/i.test(msg)) {
        setActiveSection('connect');
        showToast(msg);
      }
    }
  };

  const handleDeleteDevice = (id: string) => {
    setSavedDevices((prev) => {
      const next = prev.filter((d) => d.id !== id);
      if (activeDeviceId === id) {
        setActiveDeviceId(next[0]?.id ?? '');
        if (next.length === 0 && activeSection !== 'apk') {
          setActiveSection('connect');
        }
      }
      return next;
    });
  };

  const currentChecklist = activeDevice ? checklists[activeDevice.id] ?? {} : {};

  const handleToggleChecklistItem = (itemId: string) => {
    if (!activeDevice) return;
    setChecklists((prev) => ({
      ...prev,
      [activeDevice.id]: {
        ...(prev[activeDevice.id] ?? {}),
        [itemId]: !prev[activeDevice.id]?.[itemId],
      },
    }));
  };

  const handleResetChecklist = () => {
    if (!activeDevice) return;
    setChecklists((prev) => ({
      ...prev,
      [activeDevice.id]: {},
    }));
  };

  const handleDownloadReport = () => {
    if (!activeDevice || !analysis) return;
    const md = buildMarkdownReport(activeDevice, analysis, currentChecklist);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName = activeDevice.label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    a.href = url;
    a.download = `mountmaster-${safeName || 'device'}-report.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const renderMainContent = () => {
    if (activeSection === 'apk') {
      return <ApkScaffoldView />;
    }
    if (activeSection === 'connect' || !activeDevice || !analysis) {
      return (
        <ConnectView
          onAnalyzeDevice={handleAnalyzeDevice}
          lastUsbInfo={lastUsbInfo}
          onUsbMounted={handleUsbMounted}
        />
      );
    }
    switch (activeSection) {
      case 'overview':
        return (
          <OverviewView
            device={activeDevice}
            analysis={analysis}
            onNavigate={setActiveSection}
          />
        );
      case 'bootloader':
        return <BootloaderView device={activeDevice} analysis={analysis} />;
      case 'root':
        return <RootOptionsView device={activeDevice} analysis={analysis} />;
      case 'safe':
        return <SafeOptionsView device={activeDevice} analysis={analysis} />;
      case 'checklist':
        return (
          <ChecklistView
            device={activeDevice}
            analysis={analysis}
            checkedIds={currentChecklist}
            onToggleItem={handleToggleChecklistItem}
            onResetChecklist={handleResetChecklist}
            onDownloadReport={handleDownloadReport}
          />
        );
    }
  };

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        savedDevices={savedDevices}
        activeDeviceId={activeDeviceId}
        onSelectDevice={(dev) => {
          setActiveDeviceId(dev.id);
          setActiveSection('overview');
        }}
        onDeleteDevice={handleDeleteDevice}
        isDark={isDark}
        onToggleTheme={() => setIsDark((prev) => !prev)}
        isOpenMobile={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        hasDevice={Boolean(activeDevice)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean 1-row Contextual Header */}
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-8 flex items-center justify-between gap-4 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0 whitespace-nowrap">
              <span className="font-medium text-slate-500 dark:text-slate-400 hidden sm:inline">
                {activeDevice ? activeDevice.label : 'Workspace'}
              </span>
              <span className="text-slate-300 dark:text-slate-700 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                {SECTION_LABELS[activeSection]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isInstalled && (
              <button
                type="button"
                onClick={handleInstallApp}
                aria-label="Install MountMaster or add it to the home screen"
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Install app</span>
              </button>
            )}
            {activeDevice && analysis && (
              <button
                type="button"
                onClick={handleDownloadReport}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Report</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleHeaderMountUsb}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Usb className="w-3.5 h-3.5" />
              <span>Mount USB</span>
            </button>
          </div>
        </header>

        {headerMessage && (
          <div className="px-4 sm:px-8 pt-4">
            <div className="max-w-6xl mx-auto px-4 py-2.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-700 dark:text-slate-200">
              {headerMessage}
            </div>
          </div>
        )}

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-8 py-8">
          {renderMainContent()}
        </main>

        <footer className="px-4 sm:px-8 py-5 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
          <div className="max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span>MountMaster · Local-only Android device inspection & analysis</span>
            <span>Read-only diagnostics — verify exact firmware before flashing any device</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
