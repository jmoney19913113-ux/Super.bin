import { type ChangeEvent, type FormEvent, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  FileText,
  SlidersHorizontal,
  Upload,
  Usb,
} from 'lucide-react';
import { REFERENCE_PRESETS } from '../data/presets';
import type { DeviceSpec, PartitionScheme, UsbConnectionInfo } from '../types/device';
import { buildDeviceSpecFromDump } from '../utils/getpropParser';
import { isWebUsbSupported, mountAndroidViaWebUsb } from '../utils/webusb';
import { CopyButton } from './CopyButton';

interface ConnectViewProps {
  onAnalyzeDevice: (device: DeviceSpec) => void;
  lastUsbInfo?: UsbConnectionInfo;
  onUsbMounted: (usbInfo: UsbConnectionInfo, spec: DeviceSpec) => void;
}

type InputTab = 'usb' | 'dump' | 'manual';

const GETPROP_COMMAND = 'adb shell getprop';
const FASTBOOT_COMMAND = 'fastboot getvar all';

const SAMPLE_DUMP = `[ro.product.manufacturer]: [Google]
[ro.product.brand]: [google]
[ro.product.model]: [Pixel 8]
[ro.product.device]: [shiba]
[ro.soc.manufacturer]: [Google]
[ro.soc.model]: [Tensor G3]
[ro.product.cpu.abi]: [arm64-v8a]
[ro.build.version.release]: [15]
[ro.build.version.sdk]: [35]
[ro.product.first_api_level]: [34]
[ro.build.version.security_patch]: [2025-03-05]
[ro.build.display.id]: [AP4A.250305.002]
[ro.kernel.version]: [6.1.99-android14-11]
[ro.boot.flash.locked]: [1]
[ro.boot.verifiedbootstate]: [green]
[ro.boot.slot_suffix]: [_a]
[ro.build.ab_update]: [true]
[ro.boot.dynamic_partitions]: [true]
[ro.oem_unlock_supported]: [1]
[sys.oem_unlock_allowed]: [0]
[ro.crypto.state]: [encrypted]`;

export function ConnectView({ onAnalyzeDevice, lastUsbInfo, onUsbMounted }: ConnectViewProps) {
  const [activeTab, setActiveTab] = useState<InputTab>('usb');
  const [usbLoading, setUsbLoading] = useState(false);
  const [usbError, setUsbError] = useState<string | null>(null);
  const [dumpText, setDumpText] = useState('');
  const [dumpError, setDumpError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Manual form state
  const [manufacturer, setManufacturer] = useState('Google');
  const [model, setModel] = useState('');
  const [codename, setCodename] = useState('');
  const [androidVersion, setAndroidVersion] = useState('15');
  const [launchAndroid, setLaunchAndroid] = useState<'13+' | '12-' | 'unknown'>('13+');
  const [soc, setSoc] = useState('');
  const [kernelType, setKernelType] = useState<'gki' | 'legacy' | 'unknown'>('unknown');
  const [carrierStatus, setCarrierStatus] = useState<'unlocked' | 'carrier_locked' | 'unknown'>('unlocked');
  const [bootloaderState, setBootloaderState] = useState<'locked' | 'unlocked' | 'unknown'>('locked');
  const [partitionScheme, setPartitionScheme] = useState<PartitionScheme>('a_b');
  const [manualError, setManualError] = useState<string | null>(null);

  const webUsbAvailable = isWebUsbSupported();

  const handleMountUsb = async () => {
    setUsbError(null);
    setUsbLoading(true);
    try {
      const { usbInfo, spec } = await mountAndroidViaWebUsb();
      onUsbMounted(usbInfo, spec);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to access USB device.';
      if (/no device selected|cancelled/i.test(message)) {
        setUsbError('USB device picker closed before a phone was selected.');
      } else {
        setUsbError(message);
      }
    } finally {
      setUsbLoading(false);
    }
  };

  const handleParseDump = () => {
    setDumpError(null);
    try {
      const spec = buildDeviceSpecFromDump(dumpText, lastUsbInfo);
      onAnalyzeDevice(spec);
    } catch (err) {
      setDumpError(err instanceof Error ? err.message : 'Failed to parse property output.');
    }
  };

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDumpError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setDumpText(text);
    };
    reader.onerror = () => setDumpError('Could not read the selected file.');
    reader.readAsText(file);
  };

  const handleManualSubmit = (e: FormEvent) => {
    e.preventDefault();
    setManualError(null);
    if (!model.trim()) {
      setManualError('Enter your device model name (for example, Pixel 8, SM-S928B, or OnePlus 12).');
      return;
    }

    const sdkMap: Record<string, number> = {
      '16': 36,
      '15': 35,
      '14': 34,
      '13': 33,
      '12': 31,
      '11': 30,
      '10': 29,
    };

    const spec: DeviceSpec = {
      id: `manual-${Date.now()}`,
      label: `${manufacturer} ${model.trim()}`,
      source: 'manual',
      savedAt: new Date().toISOString(),
      manufacturer,
      brand: manufacturer,
      model: model.trim(),
      codename: codename.trim() || 'Not specified',
      soc: soc.trim() || 'Not specified',
      cpuAbi: 'arm64-v8a',
      androidVersion,
      sdkLevel: sdkMap[androidVersion] ?? null,
      launchSdkLevel: launchAndroid === '13+' ? 33 : launchAndroid === '12-' ? 31 : null,
      securityPatch: 'Unknown (manual entry)',
      buildId: 'Unknown (manual entry)',
      fingerprint: 'Manual configuration',
      kernelVersion: kernelType === 'gki' ? 'GKI 5.10+ (user confirmed)' : kernelType === 'legacy' ? 'Pre-GKI (< 5.10)' : 'Unknown',
      isGki: kernelType === 'gki' ? true : kernelType === 'legacy' ? false : null,
      regionOrCarrier: carrierStatus === 'carrier_locked' ? 'Carrier Locked Variant' : carrierStatus === 'unlocked' ? 'Unlocked Retail' : 'Unknown',
      isCarrierLocked: carrierStatus === 'carrier_locked' ? true : carrierStatus === 'unlocked' ? false : null,
      bootloaderState,
      verifiedBootState: bootloaderState === 'unlocked' ? 'orange' : bootloaderState === 'locked' ? 'green' : 'unknown',
      oemUnlockSupported: carrierStatus === 'carrier_locked' ? false : carrierStatus === 'unlocked' ? true : null,
      oemUnlockAllowed: null,
      partitionScheme,
      slotSuffix: partitionScheme === 'a_b' ? '_a' : '',
      dynamicPartitions: launchAndroid === '13+' ? true : null,
      cryptoState: 'encrypted',
      knoxWarrantyBit: '',
      cscCode: '',
      rawProperties: {},
      usbInfo: lastUsbInfo,
    };

    onAnalyzeDevice(spec);
  };

  return (
    <div className="space-y-10">
      <div className="space-y-3 max-w-3xl">
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
          Mount and inspect your Android phone before modifying it.
        </h1>
        <p className="text-base text-slate-600 dark:text-slate-400 leading-relaxed">
          Connect via WebUSB hardware descriptors, paste real <code className="text-sm font-mono text-slate-800 dark:text-slate-200">adb shell getprop</code> output, or configure your model manually to analyze bootloader unlock eligibility, exact root options, hardware risks, and safe rootless paths.
        </p>
      </div>

      {/* Mode Selector Tabs */}
      <div className="border-b border-slate-200 dark:border-slate-800">
        <div className="flex flex-wrap gap-1 -mb-px" role="tablist" aria-label="Inspection input methods">
          {[
            { id: 'usb' as const, label: 'Mount via USB', icon: Usb },
            { id: 'dump' as const, label: 'Import getprop / fastboot', icon: FileText },
            { id: 'manual' as const, label: 'Manual Entry', icon: SlidersHorizontal },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'border-blue-700 text-blue-700 dark:border-blue-400 dark:text-blue-400'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Content Panel */}
      {activeTab === 'usb' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-5 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Real Browser Hardware Read · WebUSB API
              </div>
              <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
                Read connected USB descriptors directly
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Plug your Android phone in with a data-capable USB cable (or connect a second phone over USB-C OTG). MountMaster reads real Vendor ID, Product ID, serial descriptor, manufacturer, and active USB interface mode (ADB, Fastboot, MTP, or Download Mode).
              </p>

              {!webUsbAvailable && (
                <div className="flex items-start gap-3 p-3.5 rounded-md border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 text-sm">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    WebUSB is not exposed in this browser or embedded preview frame. You can still run the full real analyzer by switching to <strong>Import getprop / fastboot</strong> or <strong>Manual Entry</strong>.
                  </span>
                </div>
              )}

              {usbError && (
                <div className="flex items-start gap-3 p-3.5 rounded-md border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-red-900 dark:text-red-200 text-sm">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{usbError}</span>
                </div>
              )}

              {lastUsbInfo && (
                <div className="p-4 rounded-md border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/20 space-y-2 text-sm">
                  <div className="font-semibold text-emerald-900 dark:text-emerald-200">
                    Last mounted: {lastUsbInfo.productName}
                  </div>
                  <div className="font-mono text-xs text-emerald-800 dark:text-emerald-300 tabular-nums flex flex-wrap gap-x-4 gap-y-1">
                    <span>VID: {lastUsbInfo.vendorIdHex}</span>
                    <span>PID: {lastUsbInfo.productIdHex}</span>
                    <span>Brand: {lastUsbInfo.detectedBrand}</span>
                    <span>Mode: {lastUsbInfo.usbMode.toUpperCase()}</span>
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleMountUsb}
                disabled={usbLoading}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-md bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Usb className="w-4 h-4" />
                <span>{usbLoading ? 'Waiting for USB picker…' : 'Mount USB Device'}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('dump')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Or paste getprop output</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              For exact bootloader, kernel & carrier data
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              USB descriptors alone cannot reveal Android build properties, carrier lock bits, or GKI kernel version. Run one read-only command on your computer (with USB Debugging authorized) and paste the result:
            </p>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>Full Android property dump</span>
                  <CopyButton text={GETPROP_COMMAND} />
                </div>
                <pre className="p-3 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-800 dark:text-slate-200 overflow-x-auto">
                  {GETPROP_COMMAND}
                </pre>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>Optional bootloader variables (Fastboot mode)</span>
                  <CopyButton text={FASTBOOT_COMMAND} />
                </div>
                <pre className="p-3 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-800 dark:text-slate-200 overflow-x-auto">
                  {FASTBOOT_COMMAND}
                </pre>
              </div>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed pt-1">
              Both commands are strictly read-only. They do not modify partitions, unlock hardware, or erase data.
            </p>
          </div>
        </div>
      )}

      {activeTab === 'dump' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
                Import real property output
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Supports <code className="font-mono text-xs">adb shell getprop</code>, <code className="font-mono text-xs">build.prop</code>, and <code className="font-mono text-xs">fastboot getvar all</code> text. Parsed 100% locally in your browser.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.prop,.log,.conf"
                onChange={handleFileUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload file</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDumpText(SAMPLE_DUMP);
                  setDumpError(null);
                }}
                className="px-3 py-2 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Load sample format
              </button>
            </div>
          </div>

          <textarea
            value={dumpText}
            onChange={(e) => setDumpText(e.target.value)}
            rows={11}
            spellCheck={false}
            placeholder={`Paste output here, e.g.:\n[ro.product.manufacturer]: [Google]\n[ro.product.model]: [Pixel 8]\n[ro.build.version.release]: [15]\n[ro.boot.flash.locked]: [1]\n[ro.boot.slot_suffix]: [_a]`}
            className="w-full p-4 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs text-slate-800 dark:text-slate-200 placeholder:text-slate-400 focus:border-blue-600 dark:focus:border-blue-400 focus:outline-none"
          />

          {dumpError && (
            <div className="flex items-start gap-2.5 p-3 rounded-md border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-sm text-red-900 dark:text-red-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{dumpError}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {dumpText.trim() ? `${dumpText.trim().split(/\r?\n/).length} lines ready to parse` : 'No data pasted yet'}
            </span>
            <button
              type="button"
              onClick={handleParseDump}
              disabled={!dumpText.trim()}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-md bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Analyze Device Properties</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {activeTab === 'manual' && (
        <form
          onSubmit={handleManualSubmit}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-6"
        >
          <div className="space-y-1">
            <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
              Configure your real device manually
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Enter your phone details from Settings → About phone to evaluate bootloader eligibility, partition target, and safe options.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Manufacturer</span>
              <select
                value={manufacturer}
                onChange={(e) => setManufacturer(e.target.value)}
                className="w-full h-10 px-3 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              >
                {['Google', 'Samsung', 'OnePlus', 'Xiaomi', 'Motorola', 'Nothing', 'Fairphone', 'Sony', 'ASUS', 'Huawei', 'OPPO', 'vivo', 'Nokia', 'LG', 'Other'].map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Model Name / Number</span>
              <input
                type="text"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="e.g. Pixel 8 Pro, SM-S928B, CPH2581"
                className="w-full h-10 px-3 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Codename (optional)</span>
              <input
                type="text"
                value={codename}
                onChange={(e) => setCodename(e.target.value)}
                placeholder="e.g. husky, e3q, houji"
                className="w-full h-10 px-3 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Current Android Version</span>
              <select
                value={androidVersion}
                onChange={(e) => setAndroidVersion(e.target.value)}
                className="w-full h-10 px-3 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              >
                {['16', '15', '14', '13', '12', '11', '10'].map((v) => (
                  <option key={v} value={v}>
                    Android {v}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Shipped With Android</span>
              <select
                value={launchAndroid}
                onChange={(e) => setLaunchAndroid(e.target.value as '13+' | '12-' | 'unknown')}
                className="w-full h-10 px-3 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="13+">Android 13 or newer (init_boot)</option>
                <option value="12-">Android 12 or older (boot)</option>
                <option value="unknown">Not sure</option>
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Carrier / Region Variant</span>
              <select
                value={carrierStatus}
                onChange={(e) => setCarrierStatus(e.target.value as 'unlocked' | 'carrier_locked' | 'unknown')}
                className="w-full h-10 px-3 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="unlocked">Unlocked Retail / International</option>
                <option value="carrier_locked">US Carrier Model (Verizon / AT&T / U)</option>
                <option value="unknown">Not sure</option>
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Current Bootloader State</span>
              <select
                value={bootloaderState}
                onChange={(e) => setBootloaderState(e.target.value as 'locked' | 'unlocked' | 'unknown')}
                className="w-full h-10 px-3 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="locked">Locked (Factory Default)</option>
                <option value="unlocked">Already Unlocked</option>
                <option value="unknown">Unknown</option>
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Kernel Type</span>
              <select
                value={kernelType}
                onChange={(e) => setKernelType(e.target.value as 'gki' | 'legacy' | 'unknown')}
                className="w-full h-10 px-3 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="unknown">Unknown (Verify via uname -r)</option>
                <option value="gki">GKI (Linux 5.10 / 5.15 / 6.1 / 6.6)</option>
                <option value="legacy">Pre-GKI (Linux 4.14 / 4.19 / 5.4)</option>
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Partition Layout</span>
              <select
                value={partitionScheme}
                onChange={(e) => setPartitionScheme(e.target.value as PartitionScheme)}
                className="w-full h-10 px-3 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="a_b">A/B Seamless Partitions</option>
                <option value="a_only">A-Only (e.g. Samsung)</option>
                <option value="unknown">Not sure</option>
              </select>
            </label>
          </div>

          <label className="block space-y-1.5 max-w-md">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Processor / SoC (optional)</span>
            <input
              type="text"
              value={soc}
              onChange={(e) => setSoc(e.target.value)}
              placeholder="e.g. Snapdragon 8 Gen 3, Tensor G3, Dimensity 9300"
              className="w-full h-10 px-3 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
            />
          </label>

          {manualError && (
            <div className="flex items-start gap-2.5 p-3 rounded-md border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-sm text-red-900 dark:text-red-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{manualError}</span>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-md bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Run Full Analysis</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </form>
      )}

      {/* Reference Profiles Section */}
      <section className="space-y-4 pt-2 border-t border-slate-200 dark:border-slate-800">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Reference hardware profiles
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Compare how MountMaster evaluates real flagship variants before connecting your own phone.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {REFERENCE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onAnalyzeDevice(preset)}
              className="group text-left p-4 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-500 transition-colors cursor-pointer"
            >
              <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">
                {preset.manufacturer} · {preset.regionOrCarrier}
              </div>
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-blue-700 dark:group-hover:text-blue-400 transition-colors">
                {preset.model}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                <span>Android {preset.androidVersion}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{preset.codename}</span>
                <span aria-hidden="true">·</span>
                <span>{preset.isCarrierLocked ? 'Carrier Locked' : preset.oemUnlockSupported ? 'Unlockable' : 'Restricted'}</span>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
