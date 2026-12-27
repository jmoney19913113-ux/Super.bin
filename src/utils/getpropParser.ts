import type { DeviceSpec, PartitionScheme } from '../types/device';

export function parseRawProperties(rawText: string): Record<string, string> {
  const props: Record<string, string> = {};
  const lines = rawText.split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    // Format 1: adb shell getprop -> [ro.product.model]: [Pixel 8 Pro]
    const getpropMatch = line.match(/^\[([^\]]+)\]:\s*\[(.*)\]$/);
    if (getpropMatch) {
      props[getpropMatch[1].trim()] = getpropMatch[2].trim();
      continue;
    }

    // Format 2: fastboot getvar all -> (bootloader) unlocked: yes  OR  product: husky
    const fastbootMatch = line.match(/^(?:\(bootloader\)\s*)?([a-zA-Z0-9_.\-/]+):\s*(.+)$/);
    if (fastbootMatch && !line.includes('://')) {
      const key = fastbootMatch[1].trim().toLowerCase();
      const val = fastbootMatch[2].trim();
      if (key !== 'finished' && key !== 'total time' && key !== 'all') {
        props[`fastboot.${key}`] = val;
      }
      continue;
    }

    // Format 3: build.prop -> ro.product.model=Pixel 8 Pro
    const eqIdx = line.indexOf('=');
    if (eqIdx > 0) {
      const key = line.slice(0, eqIdx).trim();
      const val = line.slice(eqIdx + 1).trim();
      if (key && /^[a-zA-Z0-9_.-]+$/.test(key)) {
        props[key] = val;
      }
    }
  }

  return props;
}

function pick(props: Record<string, string>, keys: string[]): string {
  for (const key of keys) {
    const value = props[key];
    if (value && value.trim().length > 0) {
      return value.trim();
    }
  }
  return '';
}

function toInt(val: string): number | null {
  const num = parseInt(val, 10);
  return Number.isFinite(num) ? num : null;
}

function detectGkiKernel(kernelVersion: string, launchSdk: number | null, sdk: number | null): boolean | null {
  const lower = kernelVersion.toLowerCase();
  if (lower.includes('android12-5.10') || lower.includes('android13-5.10') || lower.includes('android13-5.15') || lower.includes('android14-5.15') || lower.includes('android14-6.1') || lower.includes('android15-6.6') || lower.includes('android16-6.12')) {
    return true;
  }
  const majorMinor = lower.match(/\b(\d+)\.(\d+)\.\d+/);
  if (majorMinor) {
    const maj = parseInt(majorMinor[1], 10);
    const min = parseInt(majorMinor[2], 10);
    if (maj >= 6) return true;
    if (maj === 5 && min >= 10) return true;
    if (maj < 5 || (maj === 5 && min < 10)) return false;
  }
  if (launchSdk !== null) {
    return launchSdk >= 31; // Android 12+ required GKI for new launches
  }
  if (sdk !== null && sdk >= 34) {
    return null; // Upgraded devices may still run 4.19/5.4
  }
  return null;
}

export function buildDeviceSpecFromDump(rawText: string, existingUsb?: DeviceSpec['usbInfo']): DeviceSpec {
  const props = parseRawProperties(rawText);
  const propCount = Object.keys(props).length;
  if (propCount === 0) {
    throw new Error(
      'No valid Android properties found. Paste output from "adb shell getprop", "fastboot getvar all", or a build.prop file.'
    );
  }

  const manufacturer =
    pick(props, [
      'ro.product.manufacturer',
      'ro.product.system.manufacturer',
      'ro.product.vendor.manufacturer',
      'ro.product.odm.manufacturer',
    ]) ||
    existingUsb?.detectedBrand ||
    'Unknown';

  const brand =
    pick(props, ['ro.product.brand', 'ro.product.system.brand', 'ro.product.vendor.brand']) || manufacturer;

  const model =
    pick(props, [
      'ro.product.model',
      'ro.product.vendor.model',
      'ro.product.system.model',
      'ro.product.odm.model',
      'ro.product.marketname',
      'ro.oppo.market.name',
      'ro.config.marketing_name',
      'fastboot.product',
    ]) ||
    existingUsb?.productName ||
    'Unknown Android Device';

  const codename =
    pick(props, [
      'ro.product.device',
      'ro.product.name',
      'ro.build.product',
      'ro.product.board',
      'fastboot.product',
    ]) || 'Unknown';

  const socParts = [
    pick(props, ['ro.soc.manufacturer']),
    pick(props, ['ro.soc.model', 'ro.board.platform', 'ro.hardware.chipname', 'ro.hardware']),
  ].filter(Boolean);
  const soc = socParts.length > 0 ? Array.from(new Set(socParts)).join(' ') : 'Unknown';

  const cpuAbi = pick(props, ['ro.product.cpu.abi', 'ro.product.cpu.abilist']) || 'Unknown';
  const androidVersion =
    pick(props, ['ro.build.version.release', 'ro.system.build.version.release', 'ro.vendor.build.version.release']) ||
    'Unknown';
  const sdkLevel = toInt(
    pick(props, ['ro.build.version.sdk', 'ro.system.build.version.sdk', 'ro.vendor.build.version.sdk'])
  );
  const launchSdkLevel = toInt(
    pick(props, ['ro.product.first_api_level', 'ro.board.first_api_level', 'ro.vendor.api_level'])
  );
  const securityPatch = pick(props, ['ro.build.version.security_patch', 'ro.vendor.build.security_patch']) || 'Unknown';
  const buildId = pick(props, ['ro.build.display.id', 'ro.build.id', 'fastboot.version-baseband']) || 'Unknown';
  const fingerprint = pick(props, ['ro.build.fingerprint', 'ro.system.build.fingerprint']) || 'Unknown';
  const kernelVersion =
    pick(props, ['ro.kernel.version', 'ro.boot.kernel.version', 'ro.kernel.qemu.version']) ||
    (props['fastboot.kernel'] ? props['fastboot.kernel'] : 'Unknown');

  // Bootloader state
  const flashLocked = pick(props, ['ro.boot.flash.locked', 'fastboot.secure']);
  const fbUnlocked = pick(props, ['fastboot.unlocked']).toLowerCase();
  const vbState = pick(props, ['ro.boot.verifiedbootstate']).toLowerCase();
  const vbmetaDeviceState = pick(props, ['ro.boot.vbmeta.device_state']).toLowerCase();

  let bootloaderState: DeviceSpec['bootloaderState'] = 'unknown';
  if (flashLocked === '0' || fbUnlocked === 'yes' || vbmetaDeviceState === 'unlocked' || vbState === 'orange') {
    bootloaderState = 'unlocked';
  } else if (flashLocked === '1' || fbUnlocked === 'no' || vbmetaDeviceState === 'locked' || vbState === 'green') {
    bootloaderState = 'locked';
  }

  let verifiedBootState: DeviceSpec['verifiedBootState'] = 'unknown';
  if (vbState === 'green' || vbState === 'yellow' || vbState === 'orange' || vbState === 'red') {
    verifiedBootState = vbState;
  }

  const oemSupportRaw = pick(props, ['ro.oem_unlock_supported']);
  const oemAllowRaw = pick(props, ['sys.oem_unlock_allowed']);
  const oemUnlockSupported = oemSupportRaw === '1' ? true : oemSupportRaw === '0' ? false : null;
  const oemUnlockAllowed = oemAllowRaw === '1' ? true : oemAllowRaw === '0' ? false : null;

  // Partition scheme
  const slotSuffix = pick(props, ['ro.boot.slot_suffix', 'fastboot.current-slot']);
  const abUpdate = pick(props, ['ro.build.ab_update', 'ro.virtual_ab.enabled']).toLowerCase();
  let partitionScheme: PartitionScheme = 'unknown';
  if (slotSuffix || abUpdate === 'true' || pick(props, ['fastboot.slot-count']) === '2') {
    partitionScheme = 'a_b';
  } else if (abUpdate === 'false' || pick(props, ['fastboot.slot-count']) === '1') {
    partitionScheme = 'a_only';
  }

  const dynRaw = pick(props, ['ro.boot.dynamic_partitions', 'ro.boot.super_partition']).toLowerCase();
  const dynamicPartitions = dynRaw === 'true' || dynRaw === 'super' ? true : dynRaw === 'false' ? false : null;

  const cryptoState = pick(props, ['ro.crypto.state']) || 'Unknown';
  const knoxWarrantyBit = pick(props, ['ro.boot.warranty_bit', 'ro.warranty_bit']);
  const cscCode = pick(props, ['ro.csc.sales_code', 'ro.boot.sales_code', 'mdc.sys.omc_etcpath']);
  const carrierProp = pick(props, ['ro.carrier', 'ro.boot.carrier', 'ro.boot.cid', 'ro.boot.oem.carrier', 'ro.csc.sales_code']);

  // Detect US carrier lock indicators (VZW, ATT, CCT, etc.)
  const upperCarrier = `${carrierProp} ${model} ${cscCode}`.toUpperCase();
  const knownLockedCodes = ['VZW', 'ATT', 'CCT', 'CHA', 'TMB', 'TMK', 'AIO', 'USC', 'SPR'];
  const isCarrierLocked =
    knownLockedCodes.some((code) => carrierProp.toUpperCase() === code) ||
    /\b(U1?\b|SM-[GSN]\d{3}U\b|VERIZON|AT&T)\b/i.test(model) &&
      (manufacturer.toLowerCase().includes('samsung') && model.toUpperCase().endsWith('U'))
      ? true
      : carrierProp.toUpperCase() === 'UNKNOWN' || carrierProp.toUpperCase() === 'OPEN'
        ? false
        : null;

  const mergedProps = existingUsb
    ? {
        'usb.vendor_id': existingUsb.vendorIdHex,
        'usb.product_id': existingUsb.productIdHex,
        'usb.mode_detected': existingUsb.usbMode,
        ...props,
      }
    : props;

  return {
    id: `dump-${Date.now()}`,
    label: `${brand} ${model}`.replace(/^Unknown\s+/i, '').trim(),
    source: 'getprop',
    savedAt: new Date().toISOString(),
    manufacturer,
    brand,
    model,
    codename,
    soc,
    cpuAbi,
    androidVersion,
    sdkLevel,
    launchSdkLevel,
    securityPatch,
    buildId,
    fingerprint,
    kernelVersion,
    isGki: detectGkiKernel(kernelVersion, launchSdkLevel, sdkLevel),
    regionOrCarrier: carrierProp || 'Unknown',
    isCarrierLocked,
    bootloaderState,
    verifiedBootState,
    oemUnlockSupported,
    oemUnlockAllowed,
    partitionScheme,
    slotSuffix,
    dynamicPartitions,
    cryptoState,
    knoxWarrantyBit,
    cscCode,
    rawProperties: mergedProps,
    usbInfo: existingUsb,
  };
}
