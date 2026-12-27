export type SourceKind = 'webusb' | 'getprop' | 'manual' | 'preset';

export type BootloaderVerdict = 'official' | 'conditional' | 'restricted' | 'locked';

export type SupportStatus = 'recommended' | 'supported' | 'conditional' | 'unavailable';

export type SeverityLevel = 'low' | 'medium' | 'high' | 'critical';

export type PartitionScheme = 'a_b' | 'a_only' | 'unknown';

export type BootTargetPartition = 'init_boot' | 'boot' | 'recovery' | 'unknown';

export type NavSection =
  | 'connect'
  | 'overview'
  | 'bootloader'
  | 'root'
  | 'safe'
  | 'checklist'
  | 'apk';

export interface UsbInterfaceInfo {
  interfaceNumber: number;
  interfaceClass: number;
  interfaceSubclass: number;
  interfaceProtocol: number;
  label: string;
}

export interface UsbConnectionInfo {
  vendorId: number;
  productId: number;
  vendorIdHex: string;
  productIdHex: string;
  manufacturerName: string;
  productName: string;
  serialNumber: string;
  detectedBrand: string;
  usbMode: 'adb' | 'fastboot' | 'mtp' | 'download' | 'unknown';
  interfaces: UsbInterfaceInfo[];
  connectedAt: string;
}

export interface DeviceSpec {
  id: string;
  label: string;
  source: SourceKind;
  savedAt: string;
  manufacturer: string;
  brand: string;
  model: string;
  codename: string;
  soc: string;
  cpuAbi: string;
  androidVersion: string;
  sdkLevel: number | null;
  launchSdkLevel: number | null;
  securityPatch: string;
  buildId: string;
  fingerprint: string;
  kernelVersion: string;
  isGki: boolean | null;
  regionOrCarrier: string;
  isCarrierLocked: boolean | null;
  bootloaderState: 'locked' | 'unlocked' | 'unknown';
  verifiedBootState: 'green' | 'yellow' | 'orange' | 'red' | 'unknown';
  oemUnlockSupported: boolean | null;
  oemUnlockAllowed: boolean | null;
  partitionScheme: PartitionScheme;
  slotSuffix: string;
  dynamicPartitions: boolean | null;
  cryptoState: string;
  knoxWarrantyBit: string;
  cscCode: string;
  rawProperties: Record<string, string>;
  usbInfo?: UsbConnectionInfo;
  notes?: string;
}

export interface AnalysisStep {
  title: string;
  detail: string;
  command?: string;
  warning?: string;
}

export interface BootloaderAnalysis {
  verdict: BootloaderVerdict;
  verdictLabel: string;
  summary: string;
  unlockMethod: string;
  waitingPeriod: string;
  wipesData: boolean;
  hardwareRisks: string[];
  requirements: string[];
  steps: AnalysisStep[];
  recoveryNote: string;
  targetPartition: BootTargetPartition;
  targetPartitionReason: string;
}

export interface RootOptionAnalysis {
  id: 'magisk' | 'kernelsu' | 'apatch' | 'shizuku';
  name: string;
  category: 'Systemless Root' | 'Kernel-Level Root' | 'Rootless Elevated ADB';
  status: SupportStatus;
  statusLabel: string;
  requiresUnlock: boolean;
  wipesData: boolean;
  summary: string;
  eligibilityReason: string;
  pros: string[];
  cons: string[];
  commands: { label: string; command: string }[];
}

export interface RiskItem {
  id: string;
  title: string;
  severity: SeverityLevel;
  severityLabel: string;
  impact: string;
  reversible: boolean;
  reversibleLabel: string;
  mitigation: string;
}

export interface SafeAlternative {
  id: string;
  name: string;
  category: string;
  requiresComputerOnce: boolean;
  description: string;
  benefit: string;
  command?: string;
  commandNote?: string;
}

export interface ChecklistItem {
  id: string;
  phase: 'Before Unlock' | 'Backup & Firmware' | 'Flashing & Recovery';
  title: string;
  detail: string;
  critical: boolean;
}

export interface DiagnosticAnalysis {
  bootloader: BootloaderAnalysis;
  rootOptions: RootOptionAnalysis[];
  risks: RiskItem[];
  safeAlternatives: SafeAlternative[];
  checklist: ChecklistItem[];
  partitionCommands: { label: string; command: string; description: string }[];
  overallSummary: string;
}
