# @dendi.santoso/react-native-zebra-rfid-barcode

Zero-config React Native module for **Zebra RFID readers** (RFD40, RFD90, RFD8500, MC3300R, etc.) and **Zebra barcode scanners** on Android.

## Features

- **Zero Gradle Configuration:** Automatically links your Zebra `API3_LIB-*.aar` SDK via a local Maven resolver—no manual edits to `android/build.gradle`, `android/app/build.gradle`, or `node_modules`.
- **Accurate Single & Batch RFID Reads:** Properly bounds Zebra's reusable `TagData` buffer (`readTags.getLength()`) so stale tags from previous scans are never re-emitted.
- **Hardware Tag Queue Control:** Automatically purges unread tags before starting a new trigger scan and exposes `purgeTags()` for screen transitions.
- **Full Reader Lifecycle Management:** Discover newly paired devices dynamically with `getAllDevices()`, check connection state with `isReaderConnected()`, and disconnect cleanly with `disconnectDevice()`.
- **Modern React Native & Gradle Support:** Works out of the box with Android Gradle Plugin 7+ / 8+ and React Native 0.71+.

---

## 1. Installation

```sh
npm install @dendi.santoso/react-native-zebra-rfid-barcode
# or
yarn add @dendi.santoso/react-native-zebra-rfid-barcode
```

---

## 2. Zebra RFID SDK Setup (Zero Gradle Edits)

Due to Zebra Technologies' SDK license terms, Zebra's proprietary **`API3_LIB-*.aar`** binary is not bundled inside this npm package. Download the official **Zebra RFID SDK for Android** (`API3_LIB-release-*.aar`) from the [Zebra Support & Developer Portal](https://www.zebra.com/us/en/support-downloads/software/developer-tools/rfid-sdk-for-android.html), then provide it using **any one** of the options below.

You do **not** need to edit `android/build.gradle` or `android/app/build.gradle`.

### Option A: Drop Into Your Project Folder (Simplest)

Copy `API3_LIB-release-*.aar` into your React Native project's `android/app/libs/` (or `android/libs/`) directory:

```text
your-react-native-app/
└── android/
    └── app/
        └── libs/
            └── API3_LIB-release-2.0.2.114.aar
```

Build your app as usual (`npm run android`)—the module automatically detects the `.aar` and links it at build time.

### Option B: One-Time Global Machine Cache

If you work on multiple React Native projects with Zebra hardware, cache the `.aar` once on your development machine so every project resolves it automatically without copying files:

```sh
npx zebra-rfid-setup /path/to/API3_LIB-release-2.0.2.114.aar --save-global
```

### Option C: Environment Variable (CI/CD & Teams)

Point `ZEBRA_RFID_AAR_PATH` (local file/folder) or `ZEBRA_RFID_AAR_URL` (your team's private artifact URL) in your environment, `.env`, `gradle.properties`, or `android/local.properties`:

```ini
# Local path
ZEBRA_RFID_AAR_PATH=/opt/zebra-sdk/API3_LIB-release-2.0.2.114.aar

# Or private HTTP(S) artifact URL (downloaded automatically during npm install)
ZEBRA_RFID_AAR_URL=https://artifacts.internal.company.com/zebra/API3_LIB-release-2.0.2.114.aar
```

---

## 3. Android Permissions

1. Add Bluetooth permissions to `android/app/src/main/AndroidManifest.xml`:

```xml
<uses-permission android:name="android.permission.BLUETOOTH" android:maxSdkVersion="30" />
<uses-permission android:name="android.permission.BLUETOOTH_ADMIN" android:maxSdkVersion="30" />
<uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />
<uses-permission android:name="android.permission.BLUETOOTH_SCAN" />
<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
```

2. On **Android 12+ (API 31+)**, request runtime Bluetooth permissions before calling `getAllDevices()` or `connectToDevice()`:

```ts
import { PermissionsAndroid, Platform } from 'react-native';

export async function requestBluetoothPermissions(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;

  if (Platform.Version >= 31) {
    const result = await PermissionsAndroid.requestMultiple([
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
    ]);
    return (
      result['android.permission.BLUETOOTH_SCAN'] === PermissionsAndroid.RESULTS.GRANTED &&
      result['android.permission.BLUETOOTH_CONNECT'] === PermissionsAndroid.RESULTS.GRANTED
    );
  }

  const granted = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION
  );
  return granted === PermissionsAndroid.RESULTS.GRANTED;
}
```

---

## 4. Usage

```tsx
import React, { useEffect, useState } from 'react';
import { Button, FlatList, Text, TouchableOpacity, View } from 'react-native';
import {
  ZebraEvent,
  ZebraEventEmitter,
  connectToDevice,
  disconnectDevice,
  getAllDevices,
  isReaderConnected,
  purgeTags,
  type ZebraResultPayload,
  type ZebraRfidResultPayload,
} from '@dendi.santoso/react-native-zebra-rfid-barcode';

export default function ScannerScreen() {
  const [devices, setDevices] = useState<string[]>([]);
  const [rfids, setRfids] = useState<string[]>([]);
  const [barcodes, setBarcodes] = useState<string[]>([]);

  useEffect(() => {
    getAllDevices().then(setDevices);

    const rfidSub = ZebraEventEmitter.addListener(
      ZebraEvent.ON_RFID,
      (e: ZebraRfidResultPayload) => {
        setRfids((prev) => Array.from(new Set([...prev, ...e.data])));
      }
    );

    const barcodeSub = ZebraEventEmitter.addListener(
      ZebraEvent.ON_BARCODE,
      (e: ZebraResultPayload) => {
        setBarcodes((prev) => [...prev, e.data]);
      }
    );

    const connectSub = ZebraEventEmitter.addListener(
      ZebraEvent.ON_DEVICE_CONNECTED,
      (e: ZebraResultPayload) => {
        console.log('Connection status:', e.data);
      }
    );

    return () => {
      rfidSub.remove();
      barcodeSub.remove();
      connectSub.remove();
      purgeTags();
    };
  }, []);

  return (
    <View style={{ flex: 1, padding: 16 }}>
      <FlatList
        data={devices}
        keyExtractor={(item) => item}
        renderItem={({ item }) => (
          <TouchableOpacity onPress={() => connectToDevice(item)}>
            <Text>{item}</Text>
          </TouchableOpacity>
        )}
      />

      <Button
        title="Clear / Purge Tags"
        onPress={() => {
          purgeTags();
          setRfids([]);
        }}
      />

      <Button
        title="Disconnect Reader"
        onPress={async () => {
          if (await isReaderConnected()) {
            await disconnectDevice();
          }
        }}
      />

      <Text>Scanned RFIDs: {rfids.join(', ')}</Text>
      <Text>Scanned Barcodes: {barcodes.join(', ')}</Text>
    </View>
  );
}
```

---

## 5. API Reference

| Export | Signature | Description |
| --- | --- | --- |
| `getAllDevices` | `() => Promise<string[]>` | Refreshes and returns available paired Zebra scanner/RFID reader names. |
| `connectToDevice` | `(deviceName: string) => void` | Connects to the specified Zebra reader/scanner asynchronously and emits `ZebraEvent.ON_DEVICE_CONNECTED`. |
| `purgeTags` | `() => void` | Clears unread tags from the native Zebra RFID SDK queue. Useful when entering or leaving a scan screen. |
| `disconnectDevice` | `() => Promise<boolean>` | Stops active inventory, removes listeners, and disconnects the RFID reader. |
| `isReaderConnected` | `() => Promise<boolean>` | Resolves `true` if an RFID reader is currently connected. |
| `ZebraEventEmitter` | `NativeEventEmitter` | React Native event emitter for Zebra reader events. |
| `ZebraEvent.ON_DEVICE_CONNECTED` | `'onZebraConnected'` | Emits `{ data: 'Connect successfully' \| 'Connect failed' }`. |
| `ZebraEvent.ON_RFID` | `'onZebraRFIDReaded'` | Emits `{ data: string[] }` containing freshly read tag IDs from the current trigger scan. |
| `ZebraEvent.ON_BARCODE` | `'onZebraBarcodeScanned'` | Emits `{ data: string }` containing the scanned barcode string. |

---

## 6. Migrating from `react-native-zebra-rfid-barcode`

This package is **100% API-compatible** with `react-native-zebra-rfid-barcode`:

1. Remove the old package (and any `patches/react-native-zebra-rfid-barcode+*.patch` file if you used `patch-package`):
   ```sh
   npm uninstall react-native-zebra-rfid-barcode
   npm install @dendi.santoso/react-native-zebra-rfid-barcode
   ```
2. Update your imports:
   ```diff
   - import { ZebraEvent, ZebraEventEmitter, connectToDevice, getAllDevices } from 'react-native-zebra-rfid-barcode';
   + import { ZebraEvent, ZebraEventEmitter, connectToDevice, getAllDevices } from '@dendi.santoso/react-native-zebra-rfid-barcode';
   ```
3. Rebuild your Android app (`npm run android`).

---

## 7. Troubleshooting

- **`Zebra RFID SDK (API3_LIB-*.aar) was not found` during Android build:**
  Make sure `API3_LIB-release-*.aar` is placed inside `android/app/libs/`, or run `npx zebra-rfid-setup <path-to-aar> --save-global`.
- **`getAllDevices()` returns an empty array `[]`:**
  1. Pair the Zebra reader via Android System Bluetooth settings first.
  2. Ensure runtime `BLUETOOTH_CONNECT` & `BLUETOOTH_SCAN` permissions are granted on Android 12+.
  3. Verify the reader is powered on and not already connected to another host device (the blue Bluetooth LED blinks when discoverable and stays solid when connected).
- **Multi-screen navigation tips:**
  Attach `ZebraEventEmitter` listeners inside React Navigation's `useFocusEffect` rather than `useEffect`, cancel any debounced callbacks on blur, and call `purgeTags()` in the cleanup function so only the active screen processes scans.

---

## 8. License & Third-Party Notice

- **Library Source Code:** Licensed under the [MIT License](./LICENSE). Based on original work by `efernandes-tech` and `huukhuong`.
- **Zebra RFID Android SDK (`API3_LIB`):** Not included or redistributed in this package. Zebra Technologies' SDK binaries remain the property of Zebra Technologies Corporation and are subject to [Zebra's End User License Agreement (EULA)](https://www.zebra.com/eula). *Zebra* is a registered trademark of Zebra Technologies Corporation; this project is an independent community wrapper and is not affiliated with or endorsed by Zebra Technologies.
