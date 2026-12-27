import type { DeviceSpec, UsbConnectionInfo, UsbInterfaceInfo } from '../types/device';

interface WebUsbAlternate {
  interfaceClass: number;
  interfaceSubclass: number;
  interfaceProtocol: number;
}

interface WebUsbInterface {
  interfaceNumber: number;
  alternate: WebUsbAlternate;
  alternates: WebUsbAlternate[];
}

interface WebUsbConfiguration {
  interfaces: WebUsbInterface[];
}

interface WebUsbDevice {
  vendorId: number;
  productId: number;
  manufacturerName?: string;
  productName?: string;
  serialNumber?: string;
  configuration?: WebUsbConfiguration | null;
  configurations: WebUsbConfiguration[];
  open(): Promise<void>;
  close(): Promise<void>;
}

interface NavigatorWithUsb extends Navigator {
  usb?: {
    requestDevice(options: { filters: Array<{ vendorId?: number }> }): Promise<WebUsbDevice>;
    getDevices(): Promise<WebUsbDevice[]>;
  };
}

export const ANDROID_VENDOR_MAP: Record<number, string> = {
  0x18d1: 'Google',
  0x04e8: 'Samsung',
  0x2717: 'Xiaomi',
  0x2a70: 'OnePlus',
  0x22b8: 'Motorola',
  0x0fce: 'Sony',
  0x1004: 'LG',
  0x0b05: 'ASUS',
  0x12d1: 'Huawei',
  0x22d9: 'OPPO',
  0x2d95: 'vivo',
  0x2ae5: 'Fairphone',
  0x0bb4: 'HTC',
  0x2e04: 'Nokia',
  0x19d2: 'ZTE',
  0x17ef: 'Lenovo',
  0x2a45: 'Meizu',
  0x0e8d: 'MediaTek',
  0x05c6: 'Qualcomm',
  0x0489: 'Foxconn / Nothing',
  0x2f05: 'Nothing',
  0x2916: 'Android (Spreadtrum)',
  0x109b: 'Hisense',
  0x0502: 'Acer',
  0x413c: 'Dell',
  0x2080: 'Nook',
  0x1f3a: 'Allwinner',
};

export function isWebUsbSupported(): boolean {
  if (typeof navigator === 'undefined') return false;
  return Boolean((navigator as NavigatorWithUsb).usb);
}

function toHex(value: number): string {
  return `0x${value.toString(16).toUpperCase().padStart(4, '0')}`;
}

function classifyInterface(alt: WebUsbAlternate): { label: string; mode: UsbConnectionInfo['usbMode'] } {
  const { interfaceClass: cls, interfaceSubclass: sub, interfaceProtocol: proto } = alt;
  if (cls === 0xff && sub === 0x42 && proto === 0x01) {
    return { label: 'ADB Interface (Android Debug Bridge)', mode: 'adb' };
  }
  if (cls === 0xff && sub === 0x42 && proto === 0x03) {
    return { label: 'Fastboot Bootloader Interface', mode: 'fastboot' };
  }
  if (cls === 0x06 && sub === 0x01 && proto === 0x01) {
    return { label: 'MTP File Transfer (PTP/Still Image)', mode: 'mtp' };
  }
  if (cls === 0x02 && sub === 0x02) {
    return { label: 'USB CDC / Samsung Download or Modem', mode: 'download' };
  }
  if (cls === 0x08) {
    return { label: 'USB Mass Storage', mode: 'mtp' };
  }
  if (cls === 0x0a) {
    return { label: 'CDC Data Channel', mode: 'download' };
  }
  if (cls === 0xff) {
    return { label: `Vendor-Specific Interface (${toHex(sub)}/${toHex(proto)})`, mode: 'unknown' };
  }
  return { label: `USB Class ${toHex(cls)}`, mode: 'unknown' };
}

export async function mountAndroidViaWebUsb(): Promise<{ usbInfo: UsbConnectionInfo; spec: DeviceSpec }> {
  const nav = navigator as NavigatorWithUsb;
  if (!nav.usb) {
    throw new Error(
      'WebUSB is not available in this browser or context. Use Chrome, Edge, or Brave on desktop/Android OTG, or paste adb shell getprop output below.'
    );
  }

  const filters = Object.keys(ANDROID_VENDOR_MAP).map((id) => ({ vendorId: Number(id) }));
  // Allow user to pick any matching Android vendor device
  const device = await nav.usb.requestDevice({ filters });

  const interfaces: UsbInterfaceInfo[] = [];
  let usbMode: UsbConnectionInfo['usbMode'] = 'unknown';

  const config = device.configuration ?? device.configurations[0];
  if (config) {
    for (const iface of config.interfaces) {
      const alt = iface.alternate ?? iface.alternates[0];
      if (!alt) continue;
      const classified = classifyInterface(alt);
      interfaces.push({
        interfaceNumber: iface.interfaceNumber,
        interfaceClass: alt.interfaceClass,
        interfaceSubclass: alt.interfaceSubclass,
        interfaceProtocol: alt.interfaceProtocol,
        label: classified.label,
      });
      if (classified.mode === 'fastboot' || classified.mode === 'adb') {
        usbMode = classified.mode;
      } else if (usbMode === 'unknown' && classified.mode !== 'unknown') {
        usbMode = classified.mode;
      }
    }
  }

  const detectedBrand = ANDROID_VENDOR_MAP[device.vendorId] ?? device.manufacturerName ?? 'Android Device';
  const productName = device.productName?.trim() || `${detectedBrand} USB Device`;

  const usbInfo: UsbConnectionInfo = {
    vendorId: device.vendorId,
    productId: device.productId,
    vendorIdHex: toHex(device.vendorId),
    productIdHex: toHex(device.productId),
    manufacturerName: device.manufacturerName?.trim() || detectedBrand,
    productName,
    serialNumber: device.serialNumber?.trim() || 'Not exposed over USB descriptor',
    detectedBrand,
    usbMode,
    interfaces,
    connectedAt: new Date().toISOString(),
  };

  const spec: DeviceSpec = {
    id: `usb-${device.vendorId}-${device.productId}-${Date.now()}`,
    label: productName,
    source: 'webusb',
    savedAt: new Date().toISOString(),
    manufacturer: detectedBrand,
    brand: detectedBrand,
    model: productName,
    codename: 'Requires getprop for codename',
    soc: 'Requires getprop / manual selection',
    cpuAbi: 'Unknown (USB descriptor only)',
    androidVersion: 'Unknown',
    sdkLevel: null,
    launchSdkLevel: null,
    securityPatch: 'Unknown',
    buildId: 'Unknown',
    fingerprint: 'Unknown',
    kernelVersion: 'Unknown',
    isGki: null,
    regionOrCarrier: 'Unknown',
    isCarrierLocked: null,
    bootloaderState: usbMode === 'fastboot' ? 'unknown' : 'unknown',
    verifiedBootState: 'unknown',
    oemUnlockSupported: null,
    oemUnlockAllowed: null,
    partitionScheme: 'unknown',
    slotSuffix: '',
    dynamicPartitions: null,
    cryptoState: 'Unknown',
    knoxWarrantyBit: '',
    cscCode: '',
    rawProperties: {
      'usb.vendor_id': usbInfo.vendorIdHex,
      'usb.product_id': usbInfo.productIdHex,
      'usb.manufacturer': usbInfo.manufacturerName,
      'usb.product': usbInfo.productName,
      'usb.mode_detected': usbInfo.usbMode,
    },
    usbInfo,
    notes:
      'USB hardware descriptors mounted directly from your browser. To unlock exact partition, kernel, and carrier rules, also paste the output of "adb shell getprop" from this device.',
  };

  return { usbInfo, spec };
}
