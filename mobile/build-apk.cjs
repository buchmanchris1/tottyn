const { spawnSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } = require("node:fs");
const { join, resolve } = require("node:path");
const { requireReleaseOrigins, validateFirebase } = require("./release-config.cjs");

process.chdir(__dirname);
const windows = process.platform === "win32";
const root = __dirname;
const android = join(root, "android");
const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT ||
  (windows && process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, "Android", "Sdk") : "");
const signingKeys = ["ANDROID_KEYSTORE", "ANDROID_KEY_ALIAS", "ANDROID_KEYSTORE_PASSWORD", "ANDROID_KEY_PASSWORD"];
const output = join(root, "dist", "tottyn.apk");
const releaseRecord = join(root, "dist", "tottyn-release.json");
const signingMarker = "// Tottyn standalone release signing";

function run(command, args, cwd = root) {
  const result = spawnSync(command, args, { stdio: "inherit", cwd });
  if (result.error || result.status !== 0) throw new Error("Build step failed: " + args[0]);
}

function validate() {
  const issues = [];
  if (process.env.EXPO_PUBLIC_MOBILE_ENVIRONMENT !== "production") {
    issues.push("Set EXPO_PUBLIC_MOBILE_ENVIRONMENT=production.");
  }
  try { requireReleaseOrigins(); } catch (error) { issues.push(error.message); }
  try { validateFirebase(process.env.GOOGLE_SERVICES_JSON || "./google-services.json"); }
  catch (error) { issues.push(error.message); }

  const java = join(process.env.JAVA_HOME || "", "bin", windows ? "java.exe" : "java");
  const javaVersion = process.env.JAVA_HOME && spawnSync(java, ["-version"], { encoding: "utf8" });
  if (!javaVersion || javaVersion.status !== 0 || !/version "17\./.test(javaVersion.stderr)) {
    issues.push("Install JDK 17 and set JAVA_HOME to its installation directory.");
  }

  const tools = ["platform-tools", "platforms/android-36", "build-tools/36.0.0",
    "ndk/27.1.12297006", "cmake/3.22.1"];
  const missing = tools.filter((tool) => !sdk || !existsSync(join(sdk, tool)));
  if (missing.length) issues.push("Set ANDROID_HOME and install SDK packages: " + missing.join(", ") + ".");

  const missingSigning = signingKeys.filter((key) => !process.env[key]);
  if (missingSigning.length) issues.push("Set release signing variables: " + missingSigning.join(", ") + ".");
  if (process.env.ANDROID_KEYSTORE && !existsSync(resolve(process.env.ANDROID_KEYSTORE))) {
    issues.push("ANDROID_KEYSTORE must point to the existing release keystore.");
  }
  const versionCode = Number(process.env.ANDROID_VERSION_CODE);
  const previous = existsSync(releaseRecord) ? JSON.parse(readFileSync(releaseRecord, "utf8")) : { versionCode: 0 };
  if (!Number.isInteger(versionCode) || versionCode <= previous.versionCode || versionCode > 2100000000) {
    issues.push("Set ANDROID_VERSION_CODE to an integer greater than the last release (" + previous.versionCode + ").");
  }
  if (issues.length) throw new Error(issues.map((issue) => "- " + issue).join("\n"));
  process.env.ANDROID_HOME = sdk;
  process.env.ANDROID_SDK_ROOT = sdk;
  process.env.ANDROID_KEYSTORE = resolve(process.env.ANDROID_KEYSTORE);
  return { versionCode, previous };
}

function configureSigning() {
  const gradleFile = join(android, "app", "build.gradle");
  const original = readFileSync(gradleFile, "utf8").split(signingMarker)[0].trimEnd();
  writeFileSync(gradleFile, original + `

${signingMarker}
android {
    signingConfigs {
        tottynRelease {
            storeFile file(System.getenv("ANDROID_KEYSTORE"))
            storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
            keyAlias System.getenv("ANDROID_KEY_ALIAS")
            keyPassword System.getenv("ANDROID_KEY_PASSWORD")
        }
    }
    buildTypes.release.signingConfig = signingConfigs.tottynRelease
}
`);
}

try {
  const { versionCode, previous } = validate();
  const keytool = join(process.env.JAVA_HOME, "bin", windows ? "keytool.exe" : "keytool");
  const key = spawnSync(keytool, [
    "-exportcert", "-keystore", process.env.ANDROID_KEYSTORE, "-alias", process.env.ANDROID_KEY_ALIAS,
    "-storepass:env", "ANDROID_KEYSTORE_PASSWORD",
  ]);
  if (key.status !== 0 || !key.stdout?.length) throw new Error("Cannot read the configured release certificate.");
  const expectedCertificate = createHash("sha256").update(key.stdout).digest("hex");
  if (previous.certificate && expectedCertificate !== previous.certificate) {
    throw new Error("The configured signing certificate differs from the last local release.");
  }
  run(process.execPath, [join(root, "node_modules", "expo", "bin", "cli"), "prebuild", "--platform", "android", "--no-install"]);
  configureSigning();
  if (windows) run(process.env.ComSpec || "cmd.exe", ["/d", "/c", "gradlew.bat", "assembleRelease", "--no-daemon"], android);
  else run("./gradlew", ["assembleRelease", "--no-daemon"], android);

  const apk = join(android, "app", "build", "outputs", "apk", "release", "app-release.apk");
  const java = join(process.env.JAVA_HOME, "bin", windows ? "java.exe" : "java");
  const buildTools = join(sdk, "build-tools", "36.0.0");
  const signer = join(buildTools, "lib", "apksigner.jar");
  const signature = spawnSync(java, ["-jar", signer, "verify", "--print-certs", apk], { encoding: "utf8" });
  const certificate = signature.stdout?.match(/certificate SHA-256 digest:\s*([a-f0-9]{64})/i)?.[1];
  if (signature.status !== 0 || certificate?.toLowerCase() !== expectedCertificate) {
    throw new Error("The APK signature does not match the configured release certificate.");
  }
  const aapt = join(buildTools, windows ? "aapt.exe" : "aapt");
  const metadata = spawnSync(aapt, ["dump", "badging", apk], { encoding: "utf8" });
  const expected = "package: name='com.tottyn.companion' versionCode='" + versionCode + "'";
  if (metadata.status !== 0 || !metadata.stdout?.startsWith(expected) || metadata.stdout.includes("application-debuggable")) {
    throw new Error("The APK did not contain the expected release package and version code.");
  }

  mkdirSync(join(root, "dist"), { recursive: true });
  copyFileSync(apk, output);
  writeFileSync(releaseRecord, JSON.stringify({ versionCode, certificate }, null, 2) + "\n");
  console.log("APK: " + output + " (" + statSync(output).size + " bytes)");
} catch (error) {
  console.error("Release APK was not generated in this run.\n" + error.message);
  process.exitCode = 1;
}
