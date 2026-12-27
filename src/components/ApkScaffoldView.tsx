import { useState } from 'react';
import { Code2, Info } from 'lucide-react';
import { CopyButton } from './CopyButton';

const MANIFEST_XML = `<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="app.mountmaster.inspector">

    <!-- Required for mounting a second Android phone over USB-C OTG -->
    <uses-feature android:name="android.hardware.usb.host" android:required="false" />

    <application
        android:label="MountMaster"
        android:supportsRtl="true"
        android:theme="@style/Theme.Material3.DayNight.NoActionBar">

        <activity
            android:name=".MainActivity"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>

            <!-- Optional: auto-open when another phone is plugged in over OTG -->
            <intent-filter>
                <action android:name="android.hardware.usb.action.USB_DEVICE_ATTACHED" />
            </intent-filter>
        </activity>
    </application>
</manifest>`;

const INSPECTOR_KT = `package app.mountmaster.inspector

import android.os.Build
import java.io.BufferedReader
import java.io.InputStreamReader

data class RealDeviceProfile(
    val manufacturer: String,
    val model: String,
    val deviceCodename: String,
    val androidVersion: String,
    val sdkLevel: Int,
    val securityPatch: String,
    val buildId: String,
    val supportedAbis: List<String>,
    val bootFlashLocked: String,
    val verifiedBootState: String,
    val slotSuffix: String,
    val launchApiLevel: String,
    val kernelVersion: String,
    val knoxWarrantyBit: String,
    val cscSalesCode: String,
)

object DeviceInspector {
    private fun getProp(key: String): String = try {
        val process = ProcessBuilder("/system/bin/getprop", key)
            .redirectErrorStream(true)
            .start()
        BufferedReader(InputStreamReader(process.inputStream)).use {
            it.readLine()?.trim().orEmpty()
        }
    } catch (_: Exception) {
        ""
    }

    fun readCurrentPhone(): RealDeviceProfile = RealDeviceProfile(
        manufacturer = Build.MANUFACTURER,
        model = Build.MODEL,
        deviceCodename = Build.DEVICE,
        androidVersion = Build.VERSION.RELEASE,
        sdkLevel = Build.VERSION.SDK_INT,
        securityPatch = Build.VERSION.SECURITY_PATCH,
        buildId = Build.DISPLAY,
        supportedAbis = Build.SUPPORTED_ABIS.toList(),
        bootFlashLocked = getProp("ro.boot.flash.locked"),
        verifiedBootState = getProp("ro.boot.verifiedbootstate"),
        slotSuffix = getProp("ro.boot.slot_suffix"),
        launchApiLevel = getProp("ro.product.first_api_level"),
        kernelVersion = System.getProperty("os.version").orEmpty(),
        knoxWarrantyBit = getProp("ro.boot.warranty_bit"),
        cscSalesCode = getProp("ro.csc.sales_code"),
    )
}`;

const USB_HOST_KT = `package app.mountmaster.inspector

import android.content.Context
import android.hardware.usb.UsbDevice
import android.hardware.usb.UsbManager

object UsbMountManager {
    fun listAttachedPhones(context: Context): List<Map<String, Any>> {
        val usbManager = context.getSystemService(Context.USB_SERVICE) as UsbManager
        return usbManager.deviceList.values.map { device: UsbDevice ->
            mapOf(
                "vendorId" to String.format("0x%04X", device.vendorId),
                "productId" to String.format("0x%04X", device.productId),
                "manufacturer" to (device.manufacturerName ?: "Unknown"),
                "productName" to (device.productName ?: "Unknown USB Device"),
                "interfaceCount" to device.interfaceCount,
                "deviceClass" to device.deviceClass,
            )
        }
    }
}`;

type FileTab = 'manifest' | 'inspector' | 'usb';

export function ApkScaffoldView() {
  const [activeFile, setActiveFile] = useState<FileTab>('inspector');

  const currentCode =
    activeFile === 'manifest' ? MANIFEST_XML : activeFile === 'inspector' ? INSPECTOR_KT : USB_HOST_KT;
  const currentFilename =
    activeFile === 'manifest'
      ? 'AndroidManifest.xml'
      : activeFile === 'inspector'
        ? 'DeviceInspector.kt'
        : 'UsbMountManager.kt';

  return (
    <div className="space-y-8">
      <div className="space-y-2 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Android Studio Starter Blueprint
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Companion APK Guide
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 max-w-3xl leading-relaxed">
          This web workspace runs inside your browser and cannot compile a signed binary APK directly. Below is an honest breakdown of what a real Android APK can do on-device plus copy-ready Kotlin source files for Android Studio.
        </p>
      </div>

      {/* Capabilities Reality Check */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-2">
          <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            Supported inside an APK
          </div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Self-Inspection & Reporting
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Reads <code className="font-mono">Build.*</code>, <code className="font-mono">getprop</code> flags, GKI kernel version, A/B slot suffix, Knox warranty bit, CSC carrier code, and exports the exact diagnostic profile.
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-2">
          <div className="text-xs font-semibold text-blue-700 dark:text-blue-400">
            Supported with USB-C OTG cable
          </div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Mount a Second Phone
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Using Android’s <code className="font-mono">UsbManager</code> Host API, one Android phone can detect and inspect a second attached phone’s VID/PID, ADB, or Fastboot interfaces.
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-2">
          <div className="text-xs font-semibold text-amber-700 dark:text-amber-400">
            Requires Host / Bootloader Mode
          </div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Unlocking & Partition Flashing
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Android security hardware prevents any phone from unlocking its own bootloader from userspace. Flashing requires a second host (PC with platform-tools, Odin, or OTG fastboot host).
          </p>
        </div>
      </div>

      {/* Kotlin Scaffold Viewer */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
          <div className="flex flex-wrap items-center gap-1">
            {[
              { id: 'inspector' as const, label: 'DeviceInspector.kt' },
              { id: 'usb' as const, label: 'UsbMountManager.kt' },
              { id: 'manifest' as const, label: 'AndroidManifest.xml' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveFile(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeFile === tab.id
                    ? 'bg-white dark:bg-slate-800 text-blue-700 dark:text-blue-400 border border-slate-200 dark:border-slate-700'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            ))}
          </div>
          <CopyButton text={currentCode} label={`Copy ${currentFilename}`} />
        </div>

        <pre className="p-5 font-mono text-xs text-slate-800 dark:text-slate-200 overflow-x-auto leading-relaxed">
          {currentCode}
        </pre>
      </section>

      <div className="flex items-start gap-2.5 p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-600 dark:text-slate-400">
        <Info className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          To build the APK: create a new <strong>Empty Activity (Kotlin / Jetpack Compose)</strong> project in Android Studio, add these three files, connect your analyzer UI (or embed this web app’s build inside a local WebView with a <code className="font-mono text-xs">@JavascriptInterface</code> bridge returning <code className="font-mono text-xs">RealDeviceProfile</code> JSON), and run <strong>Build → Build APK(s)</strong>.
        </p>
      </div>
    </div>
  );
}
