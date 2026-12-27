import type {
  BootloaderAnalysis,
  BootTargetPartition,
  ChecklistItem,
  DeviceSpec,
  DiagnosticAnalysis,
  RiskItem,
  RootOptionAnalysis,
  SafeAlternative,
} from '../types/device';

function resolveTargetPartition(device: DeviceSpec): { partition: BootTargetPartition; reason: string } {
  const mfg = `${device.manufacturer} ${device.brand}`.toLowerCase();
  const launchSdk = device.launchSdkLevel;
  const sdk = device.sdkLevel;

  if (mfg.includes('samsung')) {
    return {
      partition: 'boot',
      reason:
        'Samsung devices do not use standard fastboot flashing. You patch the full AP_*.tar.md5 firmware archive (containing boot.img / init_boot.img + vbmeta) inside Magisk and flash via Odin Download Mode.',
    };
  }

  if (launchSdk !== null) {
    if (launchSdk >= 33) {
      return {
        partition: 'init_boot',
        reason: `Launched with API ${launchSdk} (Android 13+). Google mandates separating the generic ramdisk into init_boot.img on devices launching with Android 13 or newer.`,
      };
    }
    return {
      partition: 'boot',
      reason: `Launched with API ${launchSdk} (Android 12 or older). Even if upgraded later, devices launched before Android 13 normally store ramdisk inside boot.img.`,
    };
  }

  if (sdk !== null && sdk >= 34) {
    return {
      partition: 'init_boot',
      reason:
        'Running Android 14+. Check your extracted factory firmware zip: patch init_boot.img if present, otherwise fall back to boot.img.',
    };
  }

  return {
    partition: 'unknown',
    reason:
      'Launch API level unknown. Extract your exact matching factory ROM and verify whether init_boot.img exists. If present (Android 13+ launch), patch init_boot.img; otherwise patch boot.img.',
  };
}

function analyzeBootloader(device: DeviceSpec): BootloaderAnalysis {
  const mfg = `${device.manufacturer} ${device.brand}`.toLowerCase();
  const modelUpper = device.model.toUpperCase();
  const { partition, reason } = resolveTargetPartition(device);
  const slotNote =
    device.partitionScheme === 'a_b'
      ? `Active slot: ${device.slotSuffix || 'A/B seamless'}. Verify slot before flashing.`
      : 'Single slot (A-only) or dynamic partition scheme.';

  if (device.bootloaderState === 'unlocked') {
    return {
      verdict: 'official',
      verdictLabel: 'Already Unlocked',
      summary: `${device.model} reports an unlocked bootloader state. You can proceed directly to verified firmware inspection and rooting prep without triggering another wipe.`,
      unlockMethod: 'Bootloader already unlocked',
      waitingPeriod: 'None (completed)',
      wipesData: false,
      hardwareRisks: mfg.includes('samsung')
        ? ['Knox eFuse is likely already tripped (0x1) on Samsung hardware.']
        : ['Play Integrity checks typically fail without additional hardening or re-locking with a signed custom AVB key.'],
      requirements: ['Matching factory firmware archive for the exact current build ID', 'Backup of critical partitions and personal data'],
      steps: [
        {
          title: 'Confirm unlock and slot status in fastboot',
          detail: `Verify current slot and lock state before modifying ${partition}.`,
          command: 'fastboot getvar unlocked\nfastboot getvar current-slot',
        },
        {
          title: 'Keep a clean stock recovery image handy',
          detail: `Download exact build ${device.buildId !== 'Unknown' ? device.buildId : 'matching your phone'} so you can restore stock ${partition} immediately if a module bootloops.`,
        },
      ],
      recoveryNote: 'Keep the matching unpatched stock firmware image stored offline on your computer.',
      targetPartition: partition,
      targetPartitionReason: reason,
    };
  }

  // Carrier locked warning takes priority for US Samsung / Pixel / Motorola
  if (device.isCarrierLocked === true && mfg.includes('samsung')) {
    return {
      verdict: 'locked',
      verdictLabel: 'Carrier / Hardware Locked',
      summary: `US/Canadian carrier-model Samsung devices (${device.model}) ship with the OEM Unlocking toggle permanently removed by the bootloader. Official unlocking is not supported.`,
      unlockMethod: 'Not officially available on US/CA Snapdragon Samsung models',
      waitingPeriod: 'N/A',
      wipesData: false,
      hardwareRisks: [
        'Attempting mismatched international firmware in Odin fails or hard-bricks the bootloader.',
        'Do not pay for unverified "unlock services" without confirmed community verification on your exact baseband binary bit.',
      ],
      requirements: ['Use safe rootless alternatives (Shizuku, ADB debloating, Private DNS) instead.'],
      steps: [
        {
          title: 'Confirm exact baseband / model suffix',
          detail: 'Models ending in U, U1, or W (North America) enforce locked bootloaders, whereas international B/F/N models allow unlocking.',
          command: 'adb shell getprop ro.product.model\nadb shell getprop ro.csc.sales_code',
        },
        {
          title: 'Switch to safe rootless workflows',
          detail: 'You still have full access to Wireless Debugging, Shizuku, user-0 debloating, and encrypted Private DNS without unlocking.',
        },
      ],
      recoveryNote: 'No bootloader modifications should be attempted on this variant.',
      targetPartition: partition,
      targetPartitionReason: reason,
    };
  }

  if (mfg.includes('google') || mfg.includes('pixel')) {
    if (device.isCarrierLocked) {
      return {
        verdict: 'locked',
        verdictLabel: 'Carrier Locked Variant',
        summary: 'Verizon and certain carrier-subsidized Pixel units permanently disable OEM Unlocking even after SIM unlock.',
        unlockMethod: 'Blocked by carrier CID',
        waitingPeriod: 'N/A',
        wipesData: false,
        hardwareRisks: ['OEM Unlocking toggle remains greyed out in Developer Options.'],
        requirements: ['Verify carrier status and consider rootless Shizuku + ADB options.'],
        steps: [
          {
            title: 'Check OEM unlocking support flag',
            detail: 'A value of 0 means the carrier variant blocks bootloader unlocking.',
            command: 'adb shell getprop ro.oem_unlock_supported\nadb shell getprop sys.oem_unlock_allowed',
          },
        ],
        recoveryNote: 'Use official Pixel Repair Tool only if recovering stock software.',
        targetPartition: partition,
        targetPartitionReason: reason,
      };
    }

    return {
      verdict: 'official',
      verdictLabel: 'Official Fastboot Unlock',
      summary: `Google Pixel unlocked retail hardware (${device.model}) provides the cleanest official bootloader unlock path via standard fastboot with zero waiting period and no proprietary account tokens.`,
      unlockMethod: 'Standard fastboot flashing unlock',
      waitingPeriod: 'None (instant once OEM Unlocking is toggled)',
      wipesData: true,
      hardwareRisks: [
        'Unlocks trigger an automatic factory data reset (wipes all user apps and internal storage).',
        'A warning screen appears at every reboot until re-locked.',
        'Play Integrity Strong/Device integrity will fail unless re-locked with a compatible OS or mitigated.',
      ],
      requirements: [
        'Developer Options enabled (tap Build Number 7 times)',
        'OEM Unlocking toggle turned ON (requires internet check)',
        'USB Debugging authorized with current Android SDK Platform-Tools',
        `Battery above 70% and full off-device backup completed (${slotNote})`,
      ],
      steps: [
        {
          title: 'Enable OEM Unlocking & USB Debugging',
          detail: 'Go to Settings → System → Developer options, enable both toggles, and authorize your computer RSA prompt.',
        },
        {
          title: 'Reboot into Fastboot Bootloader mode',
          detail: 'Confirm device appears in fastboot before issuing any unlock command.',
          command: 'adb reboot bootloader\nfastboot devices',
        },
        {
          title: 'Unlock bootloader (triggers data wipe)',
          detail: 'Use Volume buttons on the phone screen to select "Unlock the bootloader", then press Power to confirm.',
          command: 'fastboot flashing unlock',
          warning: 'This immediately wipes all personal data on the phone.',
        },
        {
          title: 'Complete initial setup and re-enable debugging',
          detail: `Once booted, verify unlocked status and prepare stock ${partition}.img from Google Factory Images.`,
          command: 'adb shell getprop ro.boot.flash.locked',
        },
      ],
      recoveryNote: 'Google hosts official factory images and the web-based Android Flash Tool to return to 100% locked stock at any time.',
      targetPartition: partition,
      targetPartitionReason: reason,
    };
  }

  if (mfg.includes('samsung')) {
    return {
      verdict: 'conditional',
      verdictLabel: 'Official Unlock · Trips Knox Permanently',
      summary: `International Samsung Galaxy hardware (${device.model}${device.cscCode ? `, CSC ${device.cscCode}` : ''}) supports official unlocking via Download Mode, but unlocking permanently blows the physical Knox eFuse (0x0 → 0x1).`,
      unlockMethod: 'Download Mode long-press Volume Up + Odin flashing',
      waitingPeriod: 'None on most EU/Global units (7 days on rare newly activated CSCs)',
      wipesData: true,
      hardwareRisks: [
        'IRREVERSIBLE: Physical Knox eFuse flips from 0x0 to 0x1 permanently. Even re-locking and flashing stock firmware cannot undo it.',
        'Samsung Wallet/Pay, Secure Folder, Samsung Pass, and some corporate MDM profiles stop working permanently.',
        'Official OTA updates break while rooted; updates require flashing full HOME_CSC + patched AP archives manually via Odin.',
      ],
      requirements: [
        'Confirm model is international (not North American U/U1/W)',
        'Odin3 (Windows) or Heimdall (Linux/macOS) + Samsung USB drivers',
        'Exact matching firmware downloaded via Frija/SamFW matching your current binary bit (SW REV)',
        'Remove Google/Samsung accounts beforehand to avoid FRP lock',
      ],
      steps: [
        {
          title: 'Toggle OEM Unlocking in Developer Options',
          detail: 'If hidden, connect to Wi-Fi, ensure date/time is automatic, and check Software Update once.',
        },
        {
          title: 'Boot into Download Mode',
          detail: 'Power off completely. Hold Volume Up + Volume Down together while plugging in a USB cable connected to a computer.',
        },
        {
          title: 'Long-press Volume Up for Device Unlock Mode',
          detail: 'Confirm unlock on screen. The device immediately factory resets and wipes all storage.',
          warning: 'Confirming this permanently blows the Knox eFuse (0x1).',
        },
        {
          title: 'Flash patched AP archive via Odin',
          detail: 'Patch the full AP_*.tar.md5 file inside Magisk on-device, then flash BL + patched AP + CP + HOME_CSC/CSC in Odin.',
        },
      ],
      recoveryNote: 'Keep exact stock AP/BL/CP/CSC firmware to unbrick via Odin; remember Knox remains tripped forever.',
      targetPartition: partition,
      targetPartitionReason: reason,
    };
  }

  if (mfg.includes('oneplus') || mfg.includes('nothing') || mfg.includes('fairphone')) {
    return {
      verdict: 'official',
      verdictLabel: 'Official Fastboot Unlock',
      summary: `${device.brand} unlocked retail devices (${device.model}) generally allow clean fastboot bootloader unlocking with reversible state and community-friendly firmware recovery.`,
      unlockMethod: 'Standard fastboot flashing unlock',
      waitingPeriod: mfg.includes('fairphone') ? 'Unlock code from Fairphone portal' : 'None (instant on unlocked retail; SIM-unlock needed on T-Mobile)',
      wipesData: true,
      hardwareRisks: [
        'Factory data wipe occurs automatically upon unlocking.',
        'Widevine DRM may drop from L1 to L3 on some firmware versions until properly configured or re-locked.',
        'OnePlus/Nothing carrier variants (e.g., T-Mobile) require an official unlock.bin token after carrier SIM unlock.',
      ],
      requirements: [
        'Enable Developer Options → OEM Unlocking & USB Debugging',
        'Current Android SDK Platform-Tools & OEM USB drivers',
        `Exact matching stock payload.bin / firmware for ${device.model}`,
      ],
      steps: [
        {
          title: 'Reboot to bootloader mode',
          detail: 'Verify fastboot recognizes the phone before issuing unlock.',
          command: 'adb reboot bootloader\nfastboot devices',
        },
        {
          title: 'Run fastboot flashing unlock',
          detail: 'Confirm the warning prompt directly on the device screen using Volume + Power keys.',
          command: 'fastboot flashing unlock',
          warning: 'Erases all internal storage and user apps.',
        },
        {
          title: `Extract stock ${partition}.img`,
          detail: `Use payload-dumper-go on your matching full OTA zip to pull the exact ${partition}.img for patching.`,
        },
      ],
      recoveryNote: 'Always download the full OTA zip matching your exact installed build ID before patching.',
      targetPartition: partition,
      targetPartitionReason: reason,
    };
  }

  if (mfg.includes('xiaomi') || mfg.includes('redmi') || mfg.includes('poco')) {
    return {
      verdict: 'conditional',
      verdictLabel: 'Conditional · Mi Account Quota & Wait',
      summary: `Xiaomi/Redmi/POCO devices running HyperOS (${device.model}) strictly require community account permission, a SIM-bound Mi Account, and the official Windows Mi Unlock tool.`,
      unlockMethod: 'Official Mi Unlock Tool + HyperOS Community approval',
      waitingPeriod: '72 hours to 168+ hours (after winning daily HyperOS quota)',
      wipesData: true,
      hardwareRisks: [
        'Factory resets all data on unlock.',
        'HyperOS severely limits daily unlock quotas; China-region devices face strict residency verification blocks.',
        'Verify anti-rollback (ARB) index before downgrading firmware to prevent EDL hard-bricks.',
      ],
      requirements: [
        'Mi Account logged in on device and active SIM card using mobile data (not Wi-Fi)',
        'Xiaomi Community app (Global region) unlock permission granted',
        'Official Windows Mi Unlock Tool + Xiaomi USB drivers',
      ],
      steps: [
        {
          title: 'Apply for unlock permission (HyperOS)',
          detail: 'Open Xiaomi Community app → Settings → Set region to Global → Me → Unlock Bootloader → Apply.',
        },
        {
          title: 'Bind Mi Account & device over mobile data',
          detail: 'In Developer Options → Mi Unlock Status, turn off Wi-Fi and tap "Add account and device".',
        },
        {
          title: 'Wait required timer and run Mi Unlock',
          detail: 'Reboot to Fastboot (Volume Down + Power) and complete unlocking using the official Mi Unlock Windows app.',
          warning: 'Do not log out of your Mi Account or factory reset during the wait timer, or the timer restarts.',
        },
      ],
      recoveryNote: 'Download the official Fastboot TGZ ROM matching your region (MI/EU/IN/CN) for MiFlash emergency recovery.',
      targetPartition: partition,
      targetPartitionReason: reason,
    };
  }

  if (mfg.includes('motorola') || mfg.includes('sony')) {
    return {
      verdict: 'conditional',
      verdictLabel: 'Official Unlock Code Required',
      summary: `${device.brand} (${device.model}) provides an official web portal unlock code tied to your device ID. Carrier-locked models are excluded.`,
      unlockMethod: mfg.includes('motorola') ? 'Motorola Bootloader Unlock Portal (fastboot oem unlock)' : 'Sony Open Devices Unlock Key',
      waitingPeriod: 'Instant via portal (if eligible)',
      wipesData: true,
      hardwareRisks: [
        'Requesting the unlock code from the portal immediately voids manufacturer hardware warranty on most models.',
        'Triggers full factory data reset.',
        mfg.includes('sony') ? 'Older Sony Xperia devices may permanently lose TA/DRM keys (check modern Xperia notes).' : 'Carrier-subsidized Motorola phones (Verizon/Cricket/TracFone) return "not eligible for unlock".',
      ],
      requirements: [
        'Developer Options → OEM Unlocking enabled',
        'Manufacturer developer account',
        'Fastboot USB connection on desktop computer',
      ],
      steps: [
        {
          title: 'Retrieve bootloader unlock identifier',
          detail: mfg.includes('motorola') ? 'Extract the 5-line unlock data string and paste it into Motorola portal.' : 'Dial *#*#7378423#*#* → Service Info → Configuration to verify "Bootloader unlock allowed: Yes".',
          command: mfg.includes('motorola') ? 'adb reboot bootloader\nfastboot oem get_unlock_data' : 'adb reboot bootloader\nfastboot getvar all',
        },
        {
          title: 'Submit unlock code via fastboot',
          detail: 'Replace YOUR_KEY with the emailed unlock code.',
          command: 'fastboot oem unlock YOUR_KEY',
          warning: 'Permanently records unlock status and wipes all user data.',
        },
      ],
      recoveryNote: mfg.includes('motorola')
        ? 'Motorola Software Fix (RSA) can restore signed stock firmware cleanly.'
        : 'Sony Xperia Companion / Newflasher restores stock FTF firmware.',
      targetPartition: partition,
      targetPartitionReason: reason,
    };
  }

  if (
    mfg.includes('huawei') ||
    mfg.includes('honor') ||
    mfg.includes('oppo') ||
    mfg.includes('vivo') ||
    mfg.includes('iqoo') ||
    mfg.includes('nokia') ||
    mfg.includes('hmd') ||
    mfg.includes('lg')
  ) {
    return {
      verdict: 'locked',
      verdictLabel: 'Officially Locked / Discontinued',
      summary: `${device.brand} (${device.model}) no longer provides official public bootloader unlock codes (or heavily restricts them by region). Standard fastboot unlock commands are rejected.`,
      unlockMethod: 'Official unlock unavailable',
      waitingPeriod: 'N/A',
      wipesData: false,
      hardwareRisks: [
        'Paid third-party test-point or exploit tools carry high brick risk and malware exposure.',
        'Do not run random flashing scripts without verified model-specific hardware documentation.',
      ],
      requirements: ['Use safe rootless alternatives (Shizuku, ADB debloating, Private DNS, local firewall).'],
      steps: [
        {
          title: 'Verify if bootloader exposes any unlock flag',
          detail: 'Confirm ro.oem_unlock_supported directly over ADB before assuming anything.',
          command: 'adb shell getprop ro.oem_unlock_supported',
        },
        {
          title: 'Configure safe rootless power-user tools',
          detail: 'Wireless Debugging + Shizuku delivers elevated app permissions, package disabling, and automation with zero brick risk.',
        },
      ],
      recoveryNote: 'Keep device on signed official OTA updates; avoid unauthorized firmware loaders.',
      targetPartition: partition,
      targetPartitionReason: reason,
    };
  }

  // Generic / Unknown / USB-only fallback
  return {
    verdict: 'conditional',
    verdictLabel: 'Requires Full Property Dump',
    summary: `Initial hardware profile loaded for ${device.model}. Paste full "adb shell getprop" output so MountMaster can confirm SoC, GKI kernel, carrier locks, and exact ${partition} target.`,
    unlockMethod: 'Manufacturer-dependent (confirm via getprop)',
    waitingPeriod: 'Varies by brand and carrier',
    wipesData: true,
    hardwareRisks: [
      'Unlocking any Android bootloader triggers a mandatory factory data reset.',
      'Carrier variants and region locks can permanently block OEM Unlocking.',
    ],
    requirements: [
      'Run "adb shell getprop" and import the output in Connect & Inspect',
      'Check Settings → Developer options → OEM unlocking availability',
    ],
    steps: [
      {
        title: 'Capture complete property dump',
        detail: 'Connect the phone with USB Debugging enabled and copy the output into Connect & Inspect.',
        command: 'adb shell getprop > device_props.txt',
      },
      {
        title: 'Check fastboot unlock status (optional)',
        detail: 'Reboot to bootloader to read hardware variables without modifying anything.',
        command: 'adb reboot bootloader\nfastboot getvar all',
      },
    ],
    recoveryNote: 'Never flash an image until you have verified exact model, build ID, and slot compatibility.',
    targetPartition: partition,
    targetPartitionReason: reason,
  };
}

function analyzeRootOptions(device: DeviceSpec, bootloader: BootloaderAnalysis): RootOptionAnalysis[] {
  const mfg = `${device.manufacturer} ${device.brand}`.toLowerCase();
  const isBlocked = bootloader.verdict === 'locked';
  const isSamsung = mfg.includes('samsung');
  const isArm64 = device.cpuAbi.includes('arm64') || device.cpuAbi === 'Unknown';
  const target = bootloader.targetPartition === 'init_boot' ? 'init_boot' : 'boot';

  // Magisk
  const magisk: RootOptionAnalysis = {
    id: 'magisk',
    name: 'Magisk',
    category: 'Systemless Root',
    status: isBlocked ? 'unavailable' : 'recommended',
    statusLabel: isBlocked ? 'Blocked (Locked Bootloader)' : 'Recommended Default',
    requiresUnlock: true,
    wipesData: bootloader.verdict !== 'official' || device.bootloaderState === 'locked',
    summary: isSamsung
      ? 'Most reliable root method for international Samsung hardware by patching the full Odin AP_*.tar.md5 firmware archive.'
      : `Widely compatible systemless root by patching stock ${target}.img and flashing via fastboot. Mature module ecosystem and straightforward OTA retention.`,
    eligibilityReason: isBlocked
      ? 'Requires an unlocked bootloader, which is blocked on this device variant.'
      : isSamsung
        ? 'Patched AP archive via Odin handles Samsung’s custom bootloader format and vbmeta verification.'
        : `Compatible with Android ${device.androidVersion !== 'Unknown' ? device.androidVersion : 'devices'} via ${target}.img patching.`,
    pros: [
      'Works across both legacy and modern GKI kernels',
      'Largest library of systemless modules and recovery docs',
      'Clean uninstall / restore stock boot image if needed',
    ],
    cons: [
      'Requires unlocked bootloader (factory wipe on first unlock)',
      'Play Integrity requires ongoing module maintenance for some banking/wallet apps',
      isSamsung ? 'Manual Odin firmware updates required after unlocking' : 'Must re-patch image on major Android updates to preserve root',
    ],
    commands: isSamsung
      ? [
          {
            label: 'Confirm Samsung firmware binary version',
            command: 'adb shell getprop ro.build.PDA\nadb shell getprop ro.boot.warranty_bit',
          },
        ]
      : [
          {
            label: `Flash patched ${target} image`,
            command: `fastboot flash ${target} magisk_patched.img\nfastboot reboot`,
          },
          {
            label: `Safe rollback to stock ${target}`,
            command: `fastboot flash ${target} ${target}.img\nfastboot reboot`,
          },
        ],
  };

  // KernelSU
  const ksuStatus: RootOptionAnalysis['status'] = isBlocked
    ? 'unavailable'
    : isSamsung
      ? 'conditional'
      : device.isGki === true
        ? 'recommended'
        : device.isGki === false
          ? 'conditional'
          : 'conditional';

  const kernelsu: RootOptionAnalysis = {
    id: 'kernelsu',
    name: 'KernelSU / GKI',
    category: 'Kernel-Level Root',
    status: ksuStatus,
    statusLabel: isBlocked
      ? 'Blocked (Locked Bootloader)'
      : device.isGki === true
        ? isSamsung
          ? 'Conditional (Requires Custom Kernel)'
          : 'Strong Fit (GKI Detected)'
        : device.isGki === false
          ? 'Non-GKI (Needs Custom Built Kernel)'
          : 'Verify Kernel Version',
    requiresUnlock: true,
    wipesData: device.bootloaderState === 'locked',
    summary:
      'Kernel-space root solution that isolates root permissions per app with strong stealth and minimal userspace footprint on GKI (5.10+) Android kernels.',
    eligibilityReason: isBlocked
      ? 'Requires an unlocked bootloader.'
      : device.isGki === true
        ? `Kernel ${device.kernelVersion !== 'Unknown' ? device.kernelVersion : 'GKI 5.10+'} matches Generic Kernel Image requirements for official LKM or GKI builds.`
        : device.isGki === false
          ? `Kernel ${device.kernelVersion} is pre-GKI (< 5.10). Official prebuilt GKI images will not boot; you must compile or source a device-specific kernel.`
          : 'Check exact kernel version via "adb shell uname -r". Devices on Android 12+ GKI (5.10, 5.15, 6.1, 6.6) support LKM mode directly.',
    pros: [
      'Root access lives inside the kernel with per-app allowlists',
      'App Profile sandboxing limits exposure to banking/sensitive apps',
      'Clean LKM patching mode on modern GKI devices',
    ],
    cons: [
      'Wrong kernel version causes immediate bootloop until stock boot is restored',
      isSamsung ? 'Samsung kernels use vendor hardening; requires community-built kernel sources' : 'Requires exact KMI match (e.g., android14-6.1)',
    ],
    commands: [
      {
        label: 'Check exact kernel KMI version',
        command: 'adb shell uname -r',
      },
      ...(isBlocked
        ? []
        : [
            {
              label: `Flash KernelSU-patched ${target}`,
              command: `fastboot flash ${target} kernelsu_patched.img\nfastboot reboot`,
            },
          ]),
    ],
  };

  // APatch
  const apatchStatus: RootOptionAnalysis['status'] = isBlocked
    ? 'unavailable'
    : !isArm64
      ? 'unavailable'
      : isSamsung
        ? 'conditional'
        : 'supported';

  const apatch: RootOptionAnalysis = {
    id: 'apatch',
    name: 'APatch',
    category: 'Kernel-Level Root',
    status: apatchStatus,
    statusLabel: isBlocked
      ? 'Blocked (Locked Bootloader)'
      : !isArm64
        ? 'ARM64 Only'
        : isSamsung
          ? 'Conditional (Check CONFIG_KALLSYMS)'
          : 'Supported Alternative',
    requiresUnlock: true,
    wipesData: device.bootloaderState === 'locked',
    summary:
      'KernelPatch-based root solution for ARM64 Android kernels (3.18–6.6) that supports KernelPatch Modules (KPM) and AndroidPatch modules without compiling a full kernel.',
    eligibilityReason: isBlocked
      ? 'Requires an unlocked bootloader.'
      : !isArm64
        ? `CPU ABI "${device.cpuAbi}" is not ARM64.`
        : 'Works on most ARM64 devices with CONFIG_KALLSYMS enabled inside the kernel config.',
    pros: [
      'Broader kernel support than GKI-only KernelSU',
      'SuperKey authentication protects root shell access',
      'Patches boot.img directly on-device',
    ],
    cons: [
      'Always patches boot.img (not init_boot.img) because it patches the kernel binary itself',
      'Smaller community troubleshooting pool than Magisk',
    ],
    commands: [
      {
        label: 'Verify ARM64 architecture & kernel',
        command: 'adb shell getprop ro.product.cpu.abi\nadb shell uname -r',
      },
      ...(isBlocked
        ? []
        : [
            {
              label: 'Flash APatch kernel image (always boot)',
              command: 'fastboot flash boot apatch_patched.img\nfastboot reboot',
            },
          ]),
    ],
  };

  // Shizuku (Rootless)
  const shizuku: RootOptionAnalysis = {
    id: 'shizuku',
    name: 'Shizuku + Wireless Debugging',
    category: 'Rootless Elevated ADB',
    status: 'recommended',
    statusLabel: isBlocked ? 'Best Safe Option' : 'Safe Zero-Wipe Option',
    requiresUnlock: false,
    wipesData: false,
    summary:
      'Grants supported apps direct access to system-level ADB APIs without unlocking the bootloader, wiping data, tripping Knox, or breaking banking apps.',
    eligibilityReason: `Works on virtually all Android 11+ phones (${device.androidVersion !== 'Unknown' ? `detected Android ${device.androidVersion}` : 'including locked carrier variants'}) with zero hardware risk.`,
    pros: [
      'No bootloader unlock, no factory reset, no warranty loss',
      'Samsung Knox stays 0x0 and Play Integrity remains completely untouched',
      'Supports powerful utilities: Canta (debloat), Hail (freeze apps), App Ops, Termux automation',
    ],
    cons: [
      'Cannot modify /system partitions, mount raw block devices, or load kernel modules',
      'Wireless debugging pairing restarts after a full reboot (takes ~15 seconds to tap Start)',
    ],
    commands: [
      {
        label: 'Start Shizuku via USB ADB (one-liner)',
        command: 'adb shell sh /sdcard/Android/data/moe.shizuku.privileged.api/start.sh',
      },
    ],
  };

  return [magisk, kernelsu, apatch, shizuku];
}

function analyzeRisks(device: DeviceSpec, bootloader: BootloaderAnalysis): RiskItem[] {
  const mfg = `${device.manufacturer} ${device.brand}`.toLowerCase();
  const isSamsung = mfg.includes('samsung');
  const isLocked = bootloader.verdict === 'locked';

  const risks: RiskItem[] = [
    {
      id: 'data-wipe',
      title: 'Complete Factory Data Wipe',
      severity: device.bootloaderState === 'unlocked' || isLocked ? 'low' : 'high',
      severityLabel: device.bootloaderState === 'unlocked' ? 'Already Completed' : isLocked ? 'Not Triggered' : 'High Impact',
      impact:
        device.bootloaderState === 'unlocked'
          ? 'Your bootloader is already unlocked; flashing patched boot images does not wipe data.'
          : 'Unlocking the bootloader enforces hardware-level erasure of /data and internal storage to prevent unauthorized access.',
      reversible: false,
      reversibleLabel: 'Back up before proceeding',
      mitigation: 'Back up photos, 2FA authenticator recovery codes, Signal/WhatsApp local backups, and SMS before running unlock.',
    },
    {
      id: 'play-integrity',
      title: 'Play Integrity, Banking & Wallet Apps',
      severity: isLocked ? 'low' : 'high',
      severityLabel: isLocked ? 'Intact (Locked)' : 'High Impact',
      impact:
        'An unlocked bootloader fails hardware-backed Play Integrity checks by default. Google Wallet contactless pay, corporate email (Intune/Work Profile), and select banking apps may refuse to run.',
      reversible: true,
      reversibleLabel: 'Restored if re-locked stock',
      mitigation:
        'Test whether your critical banking apps rely on Strong Integrity before unlocking. If they do, prefer rootless Shizuku instead.',
    },
    {
      id: 'widevine',
      title: 'Widevine DRM & HD Streaming',
      severity: isLocked ? 'low' : 'medium',
      severityLabel: isLocked ? 'Intact (L1)' : 'Moderate Risk',
      impact:
        'Some OEMs drop Widevine certification from L1 (HD/4K HDR) to L3 (SD 480p) in Netflix/Prime Video when the bootloader is unlocked.',
      reversible: !isSamsung,
      reversibleLabel: isSamsung ? 'Permanent on some Samsung models' : 'Usually restored on re-lock',
      mitigation: 'Check DRM Info app before unlocking and verify model-specific XDA reports on Widevine retention.',
    },
    {
      id: 'ota',
      title: 'System Updates (OTA Workflow)',
      severity: isLocked ? 'low' : 'medium',
      severityLabel: isLocked ? 'Standard OTA' : 'Manual Maintenance',
      impact: isSamsung
        ? 'Samsung disables automatic OTA updates once Knox is tripped or bootloader is unlocked. Monthly patches require flashing via Odin.'
        : 'Modified boot/init_boot images fail incremental OTA verification. Updates require restoring stock image or using A/B inactive-slot patching.',
      reversible: true,
      reversibleLabel: 'Managed with stock images',
      mitigation: 'Follow the exact OTA-retention guide before tapping Restart on any monthly security update.',
    },
  ];

  if (isSamsung) {
    risks.unshift({
      id: 'knox-efuse',
      title: 'Samsung Knox Hardware eFuse (0x0 → 0x1)',
      severity: 'critical',
      severityLabel: 'Irreversible Hardware Fuse',
      impact:
        'Unlocking an international Samsung bootloader physically burns a one-time eFuse on the motherboard. Samsung Pay/Wallet, Secure Folder, Samsung Health sensitive features, and Knox MDM stop working permanently.',
      reversible: false,
      reversibleLabel: 'Permanent — cannot be undone',
      mitigation:
        'Only unlock if you are 100% certain you will never need Samsung Wallet, Secure Folder, or warranty repair.',
    });
  }

  return risks;
}

function buildSafeAlternatives(device: DeviceSpec): SafeAlternative[] {
  return [
    {
      id: 'shizuku',
      name: 'Shizuku (Elevated App Permissions)',
      category: 'System Control',
      requiresComputerOnce: false,
      description:
        'Uses Android Wireless Debugging (Android 11+) to provide privileged ADB APIs safely on-device without root or bootloader unlocking.',
      benefit: 'Unlocks App Ops, Canta, Hail, DarQ, and deeper automation while keeping banking apps and Knox intact.',
      command: 'adb shell sh /sdcard/Android/data/moe.shizuku.privileged.api/start.sh',
      commandNote: 'Optional USB start command if you prefer desktop ADB over Wireless Debugging.',
    },
    {
      id: 'debloat',
      name: 'Safe User-0 Debloating',
      category: 'Privacy & Performance',
      requiresComputerOnce: true,
      description:
        'Removes unwanted preinstalled carrier or OEM bloatware for the active user only without modifying read-only system partitions.',
      benefit: 'Fully reversible with one command; survives safely and cannot brick the operating system.',
      command: 'adb shell pm uninstall -k --user 0 com.example.bloatpackage\n# Restore anytime:\nadb shell cmd package install-existing com.example.bloatpackage',
      commandNote: 'Replace com.example.bloatpackage with the exact package name from Universal Android Debloater.',
    },
    {
      id: 'private-dns',
      name: 'Encrypted Private DNS (System Ad-Blocking)',
      category: 'Network & Privacy',
      requiresComputerOnce: false,
      description:
        'Configure DNS-over-TLS directly in Android Settings → Network → Private DNS (e.g., dns.adguard-dns.com or nextdns.io).',
      benefit: 'Blocks trackers and ads across almost all apps without root, VPN battery drain, or extra installs.',
      command: 'adb shell settings put global private_dns_mode hostname\nadb shell settings put global private_dns_specifier dns.adguard-dns.com',
    },
    {
      id: 'firewall',
      name: 'Local VPN Firewall (RethinkDNS / NetGuard)',
      category: 'Security',
      requiresComputerOnce: false,
      description:
        'Filters per-app internet access locally using Android’s loopback VPN API with zero traffic sent to remote servers.',
      benefit: 'Stops telemetry apps from calling home without rooting or installing custom kernels.',
    },
    {
      id: 'battery-diagnostics',
      name: 'Real Hardware & Battery Inspection via ADB',
      category: 'Diagnostics',
      requiresComputerOnce: true,
      description:
        'Read live battery health, thermal states, storage wear, and active processes straight from Android diagnostics.',
      benefit: 'Full transparency on phone health without unlocking anything.',
      command: 'adb shell dumpsys battery\nadb shell dumpsys meminfo\nadb shell df -h /data',
    },
  ];
}

function buildChecklist(device: DeviceSpec, bootloader: BootloaderAnalysis): ChecklistItem[] {
  const mfg = `${device.manufacturer} ${device.brand}`.toLowerCase();
  const isSamsung = mfg.includes('samsung');
  const target = bootloader.targetPartition === 'init_boot' ? 'init_boot' : 'boot';

  return [
    {
      id: 'backup-data',
      phase: 'Backup & Firmware',
      title: 'Full off-device backup completed',
      detail: 'Copy DCIM/photos, Documents, Downloads, WhatsApp/Signal backups, and export 2FA authenticator recovery keys off the phone.',
      critical: true,
    },
    {
      id: 'matching-firmware',
      phase: 'Backup & Firmware',
      title: `Matching stock firmware downloaded (${device.buildId !== 'Unknown' ? device.buildId : 'exact build ID'})`,
      detail: isSamsung
        ? 'Download matching AP/BL/CP/CSC archive with identical SW REV binary bit before using Odin.'
        : `Verify you have the exact unpatched ${target}.img extracted so you can recover immediately from a bootloop.`,
      critical: true,
    },
    {
      id: 'platform-tools',
      phase: 'Before Unlock',
      title: 'Official Android SDK Platform-Tools & OEM drivers installed',
      detail: 'Verify "adb devices" and "fastboot devices" recognize the phone cleanly using an original USB data cable (avoid charging-only cables).',
      critical: true,
    },
    {
      id: 'battery-level',
      phase: 'Before Unlock',
      title: 'Battery charged to at least 70%',
      detail: 'Prevents unexpected power loss during partition flashing or first boot decryption.',
      critical: true,
    },
    {
      id: 'oem-toggle',
      phase: 'Before Unlock',
      title: 'OEM Unlocking & USB Debugging verified',
      detail: 'Confirm the OEM Unlocking switch is enabled and not greyed out by a carrier restriction.',
      critical: true,
    },
    {
      id: 'banking-audit',
      phase: 'Before Unlock',
      title: 'Audited banking, wallet & work apps',
      detail: isSamsung
        ? 'Acknowledge Samsung Wallet, Secure Folder, and Knox will permanently stop working once unlocked.'
        : 'Confirm you have backup payment/auth methods if Wallet or banking apps reject an unlocked bootloader.',
      critical: false,
    },
    {
      id: 'verify-slot',
      phase: 'Flashing & Recovery',
      title: device.partitionScheme === 'a_b' ? 'Confirm active A/B slot before flashing' : 'Confirm partition layout and vbmeta policy',
      detail:
        device.partitionScheme === 'a_b'
          ? 'Run "fastboot getvar current-slot" before flashing patched images.'
          : 'Double-check whether your model requires disabling verity/verification on vbmeta (do NOT guess flags).',
      critical: false,
    },
    {
      id: 'keep-stock-local',
      phase: 'Flashing & Recovery',
      title: 'Save stock image and patched image copies together',
      detail: `Label both stock_${target}.img and magisk_patched.img with build ID ${device.buildId !== 'Unknown' ? device.buildId : 'and date'} for instant rollback.`,
      critical: false,
    },
  ];
}

function buildPartitionCommands(device: DeviceSpec, bootloader: BootloaderAnalysis) {
  const target = bootloader.targetPartition === 'init_boot' ? 'init_boot' : 'boot';
  const cmds = [
    {
      label: 'Read full device property dump',
      command: 'adb shell getprop > device_getprop.txt',
      description: 'Captures exact build ID, slot suffix, GKI status, OEM flags, and carrier code for MountMaster analysis.',
    },
    {
      label: 'Inspect kernel & CPU architecture',
      command: 'adb shell "uname -r && getprop ro.product.cpu.abi"',
      description: 'Confirms GKI compatibility for KernelSU and ARM64 support for APatch.',
    },
    {
      label: 'Inspect verified boot & lock state',
      command: 'adb shell "getprop ro.boot.flash.locked; getprop ro.boot.verifiedbootstate; getprop ro.boot.slot_suffix"',
      description: 'Returns 0 if unlocked, 1 if locked, plus active A/B partition slot.',
    },
    {
      label: 'Query fastboot hardware variables',
      command: 'adb reboot bootloader && fastboot getvar all',
      description: 'Read-only hardware query from bootloader mode. Safe on all fastboot-capable devices.',
    },
  ];

  if (bootloader.verdict !== 'locked' && !device.manufacturer.toLowerCase().includes('samsung')) {
    cmds.push({
      label: `Restore stock ${target} image (recovery)`,
      command: `fastboot flash ${target} ${target}.img && fastboot reboot`,
      description: `Reverses a broken patch or module bootloop by restoring stock ${target}.img without wiping user data.`,
    });
  }

  return cmds;
}

export function runDeviceAnalysis(device: DeviceSpec): DiagnosticAnalysis {
  const bootloader = analyzeBootloader(device);
  const rootOptions = analyzeRootOptions(device, bootloader);
  const risks = analyzeRisks(device, bootloader);
  const safeAlternatives = buildSafeAlternatives(device);
  const checklist = buildChecklist(device, bootloader);
  const partitionCommands = buildPartitionCommands(device, bootloader);

  const recommendedRoot = rootOptions.find((r) => r.status === 'recommended' && r.id !== 'shizuku');
  const overallSummary =
    bootloader.verdict === 'locked'
      ? `${device.label} is bootloader-locked by carrier or manufacturer policy. Safe rootless control via Shizuku and ADB is the recommended path.`
      : bootloader.verdict === 'official'
        ? `${device.label} supports an official bootloader unlock (${bootloader.unlockMethod}). ${recommendedRoot ? `${recommendedRoot.name} targeting ${bootloader.targetPartition}.img` : 'Magisk'} is the primary root path once backed up.`
        : `${device.label} requires conditional steps (${bootloader.waitingPeriod}) before unlocking. Review hardware risks and safe rootless alternatives first.`;

  return {
    bootloader,
    rootOptions,
    risks,
    safeAlternatives,
    checklist,
    partitionCommands,
    overallSummary,
  };
}

export function buildMarkdownReport(
  device: DeviceSpec,
  analysis: DiagnosticAnalysis,
  checkedIds: Record<string, boolean>
): string {
  const lines: string[] = [
    `# MountMaster Diagnostic Report — ${device.label}`,
    '',
    `- **Generated:** ${new Date().toISOString()}`,
    `- **Data Source:** ${device.source}`,
    `- **Manufacturer / Model:** ${device.manufacturer} ${device.model} (${device.codename})`,
    `- **SoC / ABI:** ${device.soc} · ${device.cpuAbi}`,
    `- **Android / SDK:** ${device.androidVersion} (API ${device.sdkLevel ?? 'Unknown'}, launch API ${device.launchSdkLevel ?? 'Unknown'})`,
    `- **Security Patch:** ${device.securityPatch}`,
    `- **Build ID:** ${device.buildId}`,
    `- **Kernel:** ${device.kernelVersion} (${device.isGki === true ? 'GKI' : device.isGki === false ? 'Non-GKI' : 'Unknown'})`,
    `- **Bootloader State:** ${device.bootloaderState}`,
    `- **Partition Scheme:** ${device.partitionScheme === 'a_b' ? `A/B (${device.slotSuffix || 'seamless'})` : device.partitionScheme === 'a_only' ? 'A-only' : 'Unknown'}`,
    `- **Target Patch Partition:** ${analysis.bootloader.targetPartition}`,
    '',
    `## Bootloader Unlock Verdict: ${analysis.bootloader.verdictLabel}`,
    '',
    analysis.bootloader.summary,
    '',
    `- **Method:** ${analysis.bootloader.unlockMethod}`,
    `- **Waiting Period:** ${analysis.bootloader.waitingPeriod}`,
    `- **Wipes Data:** ${analysis.bootloader.wipesData ? 'Yes (full factory reset)' : 'No'}`,
    '',
    `### Steps`,
    ...analysis.bootloader.steps.flatMap((s, i) => [
      `${i + 1}. **${s.title}** — ${s.detail}`,
      ...(s.command ? ['```bash', s.command, '```'] : []),
    ]),
    '',
    `## Rooting Options`,
    ...analysis.rootOptions.map(
      (r) => `- **${r.name}** (${r.statusLabel}): ${r.eligibilityReason}`
    ),
    '',
    `## Key Risks & Hardware Impact`,
    ...analysis.risks.map(
      (r) => `- **${r.title}** [${r.severityLabel}]: ${r.impact} *(Mitigation: ${r.mitigation})*`
    ),
    '',
    `## Pre-Flight Checklist`,
    ...analysis.checklist.map(
      (c) => `- [${checkedIds[c.id] ? 'x' : ' '}] **${c.title}** — ${c.detail}`
    ),
    '',
    `## Safe Rootless Alternatives`,
    ...analysis.safeAlternatives.map(
      (a) => `- **${a.name}**: ${a.description} (${a.benefit})`
    ),
  ];

  return lines.join('\n');
}
