import {
  CheckSquare,
  Code2,
  Cpu,
  KeyRound,
  Moon,
  ShieldCheck,
  Smartphone,
  Sun,
  Trash2,
  Usb,
  X,
} from 'lucide-react';
import type { DeviceSpec, NavSection } from '../types/device';

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  savedDevices: DeviceSpec[];
  activeDeviceId: string;
  onSelectDevice: (device: DeviceSpec) => void;
  onDeleteDevice: (id: string) => void;
  isDark: boolean;
  onToggleTheme: () => void;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
  hasDevice: boolean;
}

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: typeof Usb; requiresDevice?: boolean }> = [
  { id: 'connect', label: 'Connect & Inspect', icon: Usb },
  { id: 'overview', label: 'Device Overview', icon: Smartphone, requiresDevice: true },
  { id: 'bootloader', label: 'Bootloader Unlock', icon: KeyRound, requiresDevice: true },
  { id: 'root', label: 'Rooting Options', icon: Cpu, requiresDevice: true },
  { id: 'safe', label: 'Safe Options & Risks', icon: ShieldCheck, requiresDevice: true },
  { id: 'checklist', label: 'Checklist & Report', icon: CheckSquare, requiresDevice: true },
  { id: 'apk', label: 'Companion APK Guide', icon: Code2 },
];

export function Sidebar({
  activeSection,
  onSelectSection,
  savedDevices,
  activeDeviceId,
  onSelectDevice,
  onDeleteDevice,
  isDark,
  onToggleTheme,
  isOpenMobile,
  onCloseMobile,
  hasDevice,
}: SidebarProps) {
  const handleNav = (id: NavSection) => {
    onSelectSection(id);
    onCloseMobile();
  };

  const sidebarContent = (
    <aside className="flex flex-col h-full w-64 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
      <div className="flex items-center justify-between h-16 px-5 border-b border-slate-200 dark:border-slate-800 shrink-0">
        <button
          type="button"
          onClick={() => handleNav('connect')}
          className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
        >
          MountMaster
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
          aria-label="Close navigation menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6" aria-label="Main navigation">
        <div className="space-y-1">
          <p className="px-2.5 pb-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            Workspace
          </p>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const disabled = Boolean(item.requiresDevice && !hasDevice);
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={disabled}
                onClick={() => handleNav(item.id)}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-slate-100 dark:bg-slate-800 text-blue-700 dark:text-blue-400'
                    : disabled
                      ? 'text-slate-300 dark:text-slate-600 cursor-not-allowed'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="space-y-1 pt-4 border-t border-slate-200 dark:border-slate-800">
          <p className="px-2.5 pb-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            Saved Profiles ({savedDevices.length})
          </p>
          {savedDevices.length === 0 ? (
            <p className="px-2.5 py-2 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Mount a USB device, import getprop text, or load a reference model to keep it here.
            </p>
          ) : (
            <div className="space-y-1">
              {savedDevices.map((dev) => {
                const isSelected = dev.id === activeDeviceId;
                return (
                  <div
                    key={dev.id}
                    className={`group flex items-center justify-between gap-1 rounded-md px-2.5 py-1.5 transition-colors ${
                      isSelected
                        ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-300'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectDevice(dev);
                        onCloseMobile();
                      }}
                      className="flex-1 text-left min-w-0 cursor-pointer"
                    >
                      <div className="text-xs font-medium truncate">{dev.label}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {dev.source === 'webusb'
                          ? 'USB'
                          : dev.source === 'getprop'
                            ? 'getprop'
                            : dev.source === 'manual'
                              ? 'Manual'
                              : 'Reference'}{' '}
                        · {dev.androidVersion !== 'Unknown' ? `Android ${dev.androidVersion}` : dev.manufacturer}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteDevice(dev.id);
                      }}
                      className="p-1 rounded text-slate-400 hover:text-red-600 dark:hover:text-red-400 opacity-70 group-hover:opacity-100 transition-opacity cursor-pointer"
                      aria-label={`Remove ${dev.label}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </nav>

      <div className="p-3 border-t border-slate-200 dark:border-slate-800 shrink-0">
        <button
          type="button"
          onClick={onToggleTheme}
          className="w-full flex items-center justify-between px-2.5 py-2 text-xs font-medium rounded-md text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <span>{isDark ? 'Switch to light theme' : 'Switch to dark theme'}</span>
          {isDark ? <Sun className="w-4 h-4 shrink-0" /> : <Moon className="w-4 h-4 shrink-0" />}
        </button>
      </div>
    </aside>
  );

  return (
    <>
      <div className="hidden lg:flex shrink-0 h-screen sticky top-0">{sidebarContent}</div>

      {isOpenMobile && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full shadow-xl">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
