import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Lock,
  Search,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import type { DeviceSpec, DiagnosticAnalysis, NavSection } from '../types/device';
import { CopyButton } from './CopyButton';

interface OverviewViewProps {
  device: DeviceSpec;
  analysis: DiagnosticAnalysis;
  onNavigate: (section: NavSection) => void;
}

export function OverviewView({ device, analysis, onNavigate }: OverviewViewProps) {
  const [propQuery, setPropQuery] = useState('');

  const { bootloader, rootOptions, risks } = analysis;
  const criticalRiskCount = risks.filter((r) => r.severity === 'critical' || r.severity === 'high').length;
  const supportedRootCount = rootOptions.filter((r) => r.status === 'recommended' || r.status === 'supported').length;

  const filteredProps = useMemo(() => {
    const entries = Object.entries(device.rawProperties);
    if (!propQuery.trim()) return entries;
    const q = propQuery.trim().toLowerCase();
    return entries.filter(([k, v]) => k.toLowerCase().includes(q) || v.toLowerCase().includes(q));
  }, [device.rawProperties, propQuery]);

  const verdictColor =
    bootloader.verdict === 'official'
      ? 'text-emerald-700 dark:text-emerald-400'
      : bootloader.verdict === 'locked'
        ? 'text-red-700 dark:text-red-400'
        : 'text-amber-700 dark:text-amber-400';

  const VerdictIcon =
    bootloader.verdict === 'official'
      ? CheckCircle2
      : bootloader.verdict === 'locked'
        ? Lock
        : AlertTriangle;

  const targetLabel =
    bootloader.targetPartition === 'init_boot'
      ? 'init_boot.img'
      : bootloader.targetPartition === 'boot'
        ? 'boot.img'
        : 'Verify firmware';

  return (
    <div className="space-y-8">
      {/* Device Heading */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div className="space-y-2">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Source: {device.source === 'webusb' ? 'Live WebUSB Descriptor' : device.source === 'getprop' ? 'Parsed Property Dump' : device.source === 'manual' ? 'Manual Entry' : 'Reference Profile'}
            <span aria-hidden="true"> · </span>
            {device.manufacturer}
            {device.codename !== 'Unknown' && device.codename !== 'Not specified' ? (
              <>
                <span aria-hidden="true"> · </span>
                <span className="font-mono">{device.codename}</span>
              </>
            ) : null}
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {device.label}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-3xl leading-relaxed">
            {analysis.overallSummary}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('bootloader')}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white transition-colors whitespace-nowrap shrink-0 self-start lg:self-auto cursor-pointer"
        >
          <span>View Unlock Guide</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* 4-column Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('bootloader')}
          className="text-left p-4 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-500 transition-colors cursor-pointer"
        >
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
            Bootloader Verdict
          </div>
          <div className={`flex items-center gap-1.5 text-sm font-semibold ${verdictColor}`}>
            <VerdictIcon className="w-4 h-4 shrink-0" />
            <span>{bootloader.verdictLabel}</span>
          </div>
          <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Data wipe: {bootloader.wipesData ? 'Yes on unlock' : 'No'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('root')}
          className="text-left p-4 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-500 transition-colors cursor-pointer"
        >
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
            Target Patch Partition
          </div>
          <div className="text-sm font-semibold font-mono text-slate-900 dark:text-slate-100">
            {targetLabel}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {supportedRootCount} viable option{supportedRootCount === 1 ? '' : 's'} incl. Shizuku
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('safe')}
          className="text-left p-4 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-500 transition-colors cursor-pointer"
        >
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
            Major Risks Detected
          </div>
          <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            <ShieldCheck className="w-4 h-4 shrink-0 text-slate-600 dark:text-slate-400" />
            <span>{criticalRiskCount} high / critical</span>
          </div>
          <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {device.knoxWarrantyBit !== '' ? `Knox warranty bit: 0x${device.knoxWarrantyBit}` : 'Check Play Integrity & Widevine'}
          </div>
        </button>

        <div className="p-4 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
            Current Lock State
          </div>
          <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100 capitalize">
            {device.bootloaderState === 'unlocked' ? (
              <Unlock className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
            ) : (
              <Lock className="w-4 h-4 shrink-0 text-slate-600 dark:text-slate-400" />
            )}
            <span>{device.bootloaderState}</span>
          </div>
          <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Verified Boot: <span className="font-mono">{device.verifiedBootState}</span>
          </div>
        </div>
      </div>

      {/* Hardware Spec Grid + Partition Chain Diagram */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Hardware & Security Profile
          </h2>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
            {[
              ['Model & Codename', `${device.model} (${device.codename})`],
              ['Processor / SoC', device.soc],
              ['CPU Architecture', device.cpuAbi],
              [
                'Android & API Level',
                `Android ${device.androidVersion}${device.sdkLevel ? ` (API ${device.sdkLevel})` : ''}${device.launchSdkLevel ? ` · Launch API ${device.launchSdkLevel}` : ''}`,
              ],
              ['Build ID', device.buildId],
              ['Security Patch', device.securityPatch],
              [
                'Kernel & GKI',
                `${device.kernelVersion} · ${device.isGki === true ? 'GKI Eligible' : device.isGki === false ? 'Pre-GKI' : 'Verify with uname -r'}`,
              ],
              ['Region / Carrier', `${device.regionOrCarrier}${device.cscCode ? ` (CSC ${device.cscCode})` : ''}`],
              [
                'Partition Layout',
                device.partitionScheme === 'a_b'
                  ? `A/B Seamless${device.slotSuffix ? ` (Active slot ${device.slotSuffix})` : ''}`
                  : device.partitionScheme === 'a_only'
                    ? 'A-Only'
                    : 'Unknown',
              ],
              ['Storage Encryption', device.cryptoState],
            ].map(([label, value]) => (
              <div key={label} className="flex flex-col sm:flex-row sm:items-center justify-between py-2.5 gap-1">
                <span className="text-slate-500 dark:text-slate-400 shrink-0">{label}</span>
                <span className="font-mono text-xs text-slate-900 dark:text-slate-100 sm:text-right break-all">
                  {value}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Clean Boot Chain Diagram */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Verified Boot & Partition Chain
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Architectural path governing unlock, AVB checks, and root patching.
            </p>
          </div>

          <div className="space-y-2.5 font-mono text-xs">
            {[
              {
                name: '01. Bootloader (ABL / LK / Odin)',
                detail: bootloader.verdict === 'locked' ? 'Locked by policy' : device.bootloaderState === 'unlocked' ? 'Unlocked' : 'Unlockable (check OEM toggle)',
                highlight: bootloader.verdict === 'locked',
              },
              {
                name: '02. Verified Boot (vbmeta / AVB)',
                detail: `State: ${device.verifiedBootState.toUpperCase()}`,
                highlight: false,
              },
              {
                name: `03. Ramdisk / Kernel (${targetLabel})`,
                detail: bootloader.targetPartition === 'init_boot' ? 'Android 13+ generic ramdisk' : 'Kernel + ramdisk / Odin AP tar',
                highlight: true,
              },
              {
                name: '04. Super / Dynamic Partitions',
                detail: device.dynamicPartitions ? 'Read-only system, vendor, product' : 'Standard partition table',
                highlight: false,
              },
              {
                name: '05. Userdata (/data)',
                detail: `${device.cryptoState} · Wiped on bootloader unlock`,
                highlight: false,
              },
            ].map((node, i, arr) => (
              <div key={node.name}>
                <div
                  className={`p-3 rounded-md border ${
                    node.highlight
                      ? 'border-blue-300 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/30 text-blue-950 dark:text-blue-100'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  <div className="font-semibold">{node.name}</div>
                  <div className="text-[11px] font-sans text-slate-600 dark:text-slate-400 mt-0.5">
                    {node.detail}
                  </div>
                </div>
                {i < arr.length - 1 && (
                  <div className="flex justify-center py-0.5" aria-hidden="true">
                    <div className="w-px h-2.5 bg-slate-300 dark:bg-slate-700" />
                  </div>
                )}
              </div>
            ))}
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            {bootloader.targetPartitionReason}
          </p>
        </div>
      </div>

      {/* USB Descriptor Section (only shown if mounted via WebUSB) */}
      {device.usbInfo && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Live USB Hardware Descriptor
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Mounted via WebUSB · {device.usbInfo.vendorIdHex}:{device.usbInfo.productIdHex} · {device.usbInfo.usbMode.toUpperCase()} mode detected
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs font-mono">
            <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500 dark:text-slate-400 font-sans mb-1">Manufacturer</div>
              <div className="text-slate-900 dark:text-slate-100">{device.usbInfo.manufacturerName}</div>
            </div>
            <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500 dark:text-slate-400 font-sans mb-1">Product Name</div>
              <div className="text-slate-900 dark:text-slate-100">{device.usbInfo.productName}</div>
            </div>
            <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500 dark:text-slate-400 font-sans mb-1">USB Serial</div>
              <div className="text-slate-900 dark:text-slate-100 break-all">{device.usbInfo.serialNumber}</div>
            </div>
          </div>
          {device.usbInfo.interfaces.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-4 font-medium">Interface #</th>
                    <th className="py-2 pr-4 font-medium">Class / Subclass / Proto</th>
                    <th className="py-2 font-medium">Detected Function</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {device.usbInfo.interfaces.map((iface) => (
                    <tr key={iface.interfaceNumber}>
                      <td className="py-2 pr-4 font-mono tabular-nums">{iface.interfaceNumber}</td>
                      <td className="py-2 pr-4 font-mono tabular-nums">
                        {iface.interfaceClass} / {iface.interfaceSubclass} / {iface.interfaceProtocol}
                      </td>
                      <td className="py-2 text-slate-700 dark:text-slate-300">{iface.label}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Raw Properties Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Parsed Properties ({Object.keys(device.rawProperties).length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Inspect raw Android key/value flags extracted from your import or profile.
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={propQuery}
              onChange={(e) => setPropQuery(e.target.value)}
              placeholder="Filter keys or values…"
              className="w-full h-9 pl-9 pr-3 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
            />
          </div>
        </div>

        {Object.keys(device.rawProperties).length === 0 ? (
          <div className="p-6 text-center text-sm text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-700 rounded-md">
            No raw getprop lines loaded for this manual profile. Run <code className="font-mono text-xs">adb shell getprop</code> and import it in Connect & Inspect to browse every hardware property.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-80 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-md">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
                <tr className="text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-3 font-medium">Property Key</th>
                  <th className="py-2.5 px-3 font-medium">Value</th>
                  <th className="py-2.5 px-3 font-medium text-right w-20">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredProps.slice(0, 150).map(([k, v]) => (
                  <tr key={k} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2 px-3 font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">{k}</td>
                    <td className="py-2 px-3 font-mono text-slate-900 dark:text-slate-100 break-all">{v || '""'}</td>
                    <td className="py-2 px-3 text-right">
                      <CopyButton text={`${k}=${v}`} label="Copy" />
                    </td>
                  </tr>
                ))}
                {filteredProps.length === 0 && (
                  <tr>
                    <td colSpan={3} className="py-6 px-3 text-center text-slate-500 dark:text-slate-400">
                      No properties match “{propQuery}”.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
