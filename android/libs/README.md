# Zebra SDK Libraries Notice

Proprietary Zebra RFID SDK binaries (`API3_LIB-*.aar`) are intentionally **not** stored in this directory or distributed in the published npm package in order to comply with Zebra Technologies' SDK End User License Agreement (EULA).

When consuming `@dendi.santoso/react-native-zebra-rfid-barcode` in a React Native app, provide your official `API3_LIB-*.aar` via any of the zero-config methods documented in the root `README.md` (for example, placing `API3_LIB-*.aar` in `<your-app>/android/app/libs/` or running `npx zebra-rfid-setup <path-to-aar> --save-global`).
