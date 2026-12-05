import { execFileSync, spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

if (process.platform !== "darwin") {
  console.error("dev:mac is only supported on macOS.");
  process.exit(1);
}

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const runner = path.join(repoRoot, "scripts", "macos-dev-runner.sh");
const setupCert = path.join(repoRoot, "scripts", "macos-setup-dev-cert.sh");
const identity = process.env.SHOTLET_SIGN_IDENTITY || "Shotlet Dev";

try {
  const identities = execFileSync("security", ["find-identity", "-v", "-p", "codesigning"], { encoding: "utf8" });
  if (!identities.includes(`"${identity}"`)) {
    console.log(`Setting up code signing identity "${identity}" so macOS retains permissions across rebuilds...`);
    execFileSync("bash", [setupCert], { cwd: repoRoot, stdio: "inherit", env: { ...process.env, SHOTLET_SIGN_IDENTITY: identity } });
  }
} catch {
  // Continue without aborting if keychain inspection is restricted.
}

const userArgs = process.argv.slice(2);
const tauriArgs = ["run", "tauri", "--", "dev"];
if (!userArgs.includes("--additional-watch-folders")) {
  tauriArgs.push("--additional-watch-folders", path.join(repoRoot, "crates"));
}
tauriArgs.push(...userArgs);

const child = spawn("npm", tauriArgs, {
  cwd: repoRoot,
  stdio: "inherit",
  env: {
    ...process.env,
    CARGO_TARGET_AARCH64_APPLE_DARWIN_RUNNER: runner,
    CARGO_TARGET_X86_64_APPLE_DARWIN_RUNNER: runner,
    SHOTLET_SIGN_IDENTITY: identity,
  },
});

for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, () => {
    child.kill(sig);
  });
}

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 0);
});
