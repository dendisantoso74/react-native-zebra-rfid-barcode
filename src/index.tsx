import { NativeEventEmitter, NativeModules, Platform } from 'react-native';

const LINKING_ERROR =
  `The package '@dendi.santoso/react-native-zebra-rfid-barcode' doesn't seem to be linked. Make sure: \n\n` +
  Platform.select({ ios: "- You have run 'pod install'\n", default: '' }) +
  '- You rebuilt the app after installing the package\n' +
  '- You are not using Expo Go\n';

const ZebraRfidBarcode = NativeModules.ZebraRfidBarcode
  ? NativeModules.ZebraRfidBarcode
  : new Proxy(
      {},
      {
        get() {
          throw new Error(LINKING_ERROR);
        },
      }
    );

export const getAllDevices = async (): Promise<string[]> => {
  return await ZebraRfidBarcode.getAllDevices();
};

export const connectToDevice = (deviceName: string): void => {
  return ZebraRfidBarcode.connectToDevice(deviceName);
};

export const purgeTags = (): void => {
  if (typeof NativeModules.ZebraRfidBarcode?.purgeTags === 'function') {
    NativeModules.ZebraRfidBarcode.purgeTags();
  }
};

export const disconnectDevice = async (): Promise<boolean> => {
  if (typeof NativeModules.ZebraRfidBarcode?.disconnectDevice === 'function') {
    return await NativeModules.ZebraRfidBarcode.disconnectDevice();
  }
  return false;
};

export const isReaderConnected = async (): Promise<boolean> => {
  if (typeof NativeModules.ZebraRfidBarcode?.isReaderConnected === 'function') {
    return await NativeModules.ZebraRfidBarcode.isReaderConnected();
  }
  return false;
};

export interface ZebraResultPayload {
  data: string;
}

export interface ZebraRfidResultPayload {
  data: string[];
}

export const ZebraEventEmitter = new NativeEventEmitter(ZebraRfidBarcode);

export enum ZebraEvent {
  ON_DEVICE_CONNECTED = 'onZebraConnected',
  ON_RFID = 'onZebraRFIDReaded',
  ON_BARCODE = 'onZebraBarcodeScanned',
}
