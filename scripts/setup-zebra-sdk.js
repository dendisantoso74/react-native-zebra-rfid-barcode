#!/usr/bin/env node
/* eslint-disable */
/**
 * Zero-Config Local Maven Repository Generator for Zebra RFID Android SDK (API3_LIB-*.aar)
 *
 * To comply with Zebra Technologies' SDK EULA, proprietary API3_LIB-*.aar binaries
 * are NOT bundled in the published npm package. Instead, this script automatically
 * locates the developer's official API3_LIB-*.aar (from CLI argument, ZEBRA_RFID_AAR_PATH,
 * ZEBRA_RFID_AAR_URL, project android/app/libs, or ~/.zebra-rfid-sdk) and generates
 * a local Maven repository inside android/maven-repo/ so Gradle links it with zero config.
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const http = require('http');
const https = require('https');

const PACKAGE_ROOT = path.resolve(__dirname, '..');
const MAVEN_REPO_DIR = path.join(PACKAGE_ROOT, 'android', 'maven-repo');
const GLOBAL_CACHE_DIR = path.join(os.homedir(), '.zebra-rfid-sdk');
const GROUP_ID = 'com.zebra.rfid';
const ARTIFACT_ID = 'api3';

const args = process.argv.slice(2);
const isPostinstall = args.includes('--postinstall');
const saveGlobal = args.includes('--save-global');
const showHelp = args.includes('--help') || args.includes('-h');
const positionalArg = args.find((a) => !a.startsWith('-'));

if (showHelp) {
  console.log(`
Usage:
  npx zebra-rfid-setup [path-or-url-to-API3_LIB.aar] [--save-global]

Options:
  --save-global   Also copy the .aar into ~/.zebra-rfid-sdk/ so all future
                  React Native projects on this machine resolve it automatically.
  --postinstall   Internal quiet mode used during npm install.

Environment variables supported automatically:
  ZEBRA_RFID_AAR_PATH   Absolute or relative path to API3_LIB-*.aar
  ZEBRA_RFID_AAR_URL    Internal/private HTTP(S) URL to download API3_LIB-*.aar
`);
  process.exit(0);
}

function findConsumerProjectRoot() {
  if (process.env.INIT_CWD && fs.existsSync(process.env.INIT_CWD)) {
    return path.resolve(process.env.INIT_CWD);
  }
  // If installed inside <app>/node_modules/@scope/pkg -> go up 3 levels
  const parts = PACKAGE_ROOT.split(path.sep);
  const nmIndex = parts.lastIndexOf('node_modules');
  if (nmIndex > 0) {
    return parts.slice(0, nmIndex).join(path.sep);
  }
  return null;
}

function isZebraRfidAarName(filename) {
  const lower = filename.toLowerCase();
  return (
    lower.endsWith('.aar') &&
    (lower.includes('api3_lib') || lower.includes('rfidapi3') || lower.includes('zebra'))
  );
}

function findAarInDirectory(dirPath) {
  if (!dirPath || !fs.existsSync(dirPath)) {
    return null;
  }
  try {
    const entries = fs.readdirSync(dirPath);
    const preferred = entries.filter(isZebraRfidAarName).sort().reverse();
    if (preferred.length > 0) {
      return path.join(dirPath, preferred[0]);
    }
  } catch (_) {
    // Ignore unreadable directories
  }
  return null;
}

function extractVersionFromFilename(filename) {
  const match = path
    .basename(filename, '.aar')
    .match(/(\d+(?:\.\d+){1,4})/);
  return match ? match[1] : '2.0.2.114';
}

function downloadFile(url, destPath) {
  return new Promise((resolve, reject) => {
    const client = url.startsWith('https://') ? https : http;
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    const file = fs.createWriteStream(destPath);

    const request = client.get(url, (response) => {
      if (
        response.statusCode >= 300 &&
        response.statusCode < 400 &&
        response.headers.location
      ) {
        file.close();
        fs.unlinkSync(destPath);
        downloadFile(response.headers.location, destPath).then(resolve, reject);
        return;
      }
      if (response.statusCode !== 200) {
        file.close();
        if (fs.existsSync(destPath)) fs.unlinkSync(destPath);
        reject(new Error(`HTTP ${response.statusCode} when downloading ${url}`));
        return;
      }
      response.pipe(file);
      file.on('finish', () => {
        file.close(() => resolve(destPath));
      });
    });

    request.on('error', (err) => {
      file.close();
      if (fs.existsSync(destPath)) fs.unlinkSync(destPath);
      reject(err);
    });
  });
}

function readEnvFileVar(projectRoot, key) {
  if (!projectRoot) return null;
  const envFile = path.join(projectRoot, '.env');
  if (!fs.existsSync(envFile)) return null;
  try {
    const lines = fs.readFileSync(envFile, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const idx = trimmed.indexOf('=');
      if (idx === -1) continue;
      const k = trimmed.slice(0, idx).trim();
      if (k === key) {
        return trimmed
          .slice(idx + 1)
          .trim()
          .replace(/^['"]|['"]$/g, '');
      }
    }
  } catch (_) {
    // Ignore .env parse errors
  }
  return null;
}

function generateLocalMavenRepo(aarSourcePath) {
  const version = extractVersionFromFilename(aarSourcePath);
  const artifactDir = path.join(
    MAVEN_REPO_DIR,
    ...GROUP_ID.split('.'),
    ARTIFACT_ID,
    version
  );

  // Clean previous maven-repo first to avoid multiple versions
  if (fs.existsSync(MAVEN_REPO_DIR)) {
    fs.rmSync(MAVEN_REPO_DIR, { recursive: true, force: true });
  }
  fs.mkdirSync(artifactDir, { recursive: true });

  const targetAar = path.join(artifactDir, `${ARTIFACT_ID}-${version}.aar`);
  const targetPom = path.join(artifactDir, `${ARTIFACT_ID}-${version}.pom`);
  const propsFile = path.join(MAVEN_REPO_DIR, 'artifact.properties');

  fs.copyFileSync(aarSourcePath, targetAar);

  const pomXml = `<?xml version="1.0" encoding="UTF-8"?>
<project xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd"
    xmlns="http://maven.apache.org/POM/4.0.0"
    xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <modelVersion>4.0.0</modelVersion>
  <groupId>${GROUP_ID}</groupId>
  <artifactId>${ARTIFACT_ID}</artifactId>
  <version>${version}</version>
  <packaging>aar</packaging>
</project>
`;
  fs.writeFileSync(targetPom, pomXml, 'utf8');
  fs.writeFileSync(
    propsFile,
    `groupId=${GROUP_ID}\nartifactId=${ARTIFACT_ID}\nversion=${version}\nsource=${path.basename(aarSourcePath)}\n`,
    'utf8'
  );

  if (saveGlobal) {
    fs.mkdirSync(GLOBAL_CACHE_DIR, { recursive: true });
    const cachedPath = path.join(GLOBAL_CACHE_DIR, path.basename(aarSourcePath));
    if (path.resolve(aarSourcePath) !== path.resolve(cachedPath)) {
      fs.copyFileSync(aarSourcePath, cachedPath);
      console.log(`[zebra-rfid] Cached SDK globally at: ${cachedPath}`);
    }
  }

  console.log(
    `[zebra-rfid] Generated Local Maven artifact ${GROUP_ID}:${ARTIFACT_ID}:${version} from ${aarSourcePath}`
  );
}

async function main() {
  // Skip when running inside this library's own repo during development unless explicitly invoked with an argument
  const consumerRoot = findConsumerProjectRoot();
  if (
    isPostinstall &&
    (!consumerRoot || path.resolve(consumerRoot) === path.resolve(PACKAGE_ROOT))
  ) {
    return;
  }

  let resolvedAarPath = null;
  const urlSource =
    (positionalArg && /^https?:\/\//i.test(positionalArg) ? positionalArg : null) ||
    process.env.ZEBRA_RFID_AAR_URL ||
    readEnvFileVar(consumerRoot, 'ZEBRA_RFID_AAR_URL');

  const pathSource =
    (positionalArg && !/^https?:\/\//i.test(positionalArg) ? positionalArg : null) ||
    process.env.ZEBRA_RFID_AAR_PATH ||
    readEnvFileVar(consumerRoot, 'ZEBRA_RFID_AAR_PATH');

  if (pathSource) {
    const candidate = path.isAbsolute(pathSource)
      ? pathSource
      : path.resolve(consumerRoot || process.cwd(), pathSource);
    if (fs.existsSync(candidate)) {
      resolvedAarPath = fs.statSync(candidate).isDirectory()
        ? findAarInDirectory(candidate)
        : candidate;
    }
  }

  if (!resolvedAarPath && urlSource) {
    const filename =
      path.basename(new URL(urlSource).pathname) || 'API3_LIB-release-2.0.2.114.aar';
    const downloadDest = path.join(GLOBAL_CACHE_DIR, filename);
    console.log(`[zebra-rfid] Downloading Zebra RFID SDK from ${urlSource}...`);
    resolvedAarPath = await downloadFile(urlSource, downloadDest);
  }

  if (!resolvedAarPath && consumerRoot) {
    resolvedAarPath =
      findAarInDirectory(path.join(consumerRoot, 'android', 'app', 'libs')) ||
      findAarInDirectory(path.join(consumerRoot, 'android', 'libs'));
  }

  if (!resolvedAarPath) {
    resolvedAarPath =
      findAarInDirectory(GLOBAL_CACHE_DIR) ||
      findAarInDirectory(path.join(PACKAGE_ROOT, 'android', 'libs'));
  }

  if (resolvedAarPath && fs.existsSync(resolvedAarPath)) {
    generateLocalMavenRepo(resolvedAarPath);
    return;
  }

  if (isPostinstall) {
    console.log(
      '[zebra-rfid] Notice: Zebra API3_LIB-*.aar not yet configured. ' +
        'Drop API3_LIB-*.aar into android/app/libs/ (auto-detected at Gradle build time) ' +
        'or run: npx zebra-rfid-setup <path-to-API3_LIB.aar> --save-global'
    );
    return;
  }

  console.error(
    '[zebra-rfid] Error: Could not locate API3_LIB-*.aar.\n' +
      'Provide a path/URL: npx zebra-rfid-setup <path-or-url-to-API3_LIB.aar> [--save-global]\n' +
      'Or place API3_LIB-*.aar into your project\'s android/app/libs/ folder.'
  );
  process.exit(1);
}

main().catch((err) => {
  if (isPostinstall) {
    console.warn(`[zebra-rfid] Warning during SDK setup: ${err.message}`);
    process.exit(0);
  }
  console.error(`[zebra-rfid] Failed: ${err.message}`);
  process.exit(1);
});
