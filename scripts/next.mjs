// Runs the Next.js CLI. If the operating system blocks the native compiler (for example Windows
// Application Control), it falls back to the official WebAssembly build of the same compiler.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);

function nativeCompilerLoads() {
  const suffix =
    { win32: "-msvc", linux: process.report.getReport().header.glibcVersionRuntime ? "-gnu" : "-musl" }[process.platform] ?? "";
  try {
    require(`@next/swc-${process.platform}-${process.arch}${suffix}`);
    return true;
  } catch {
    return false;
  }
}

const env = { ...process.env };
if (!nativeCompilerLoads()) {
  env.NEXT_TEST_WASM_DIR = path.dirname(require.resolve("@next/swc-wasm-nodejs/package.json"));
  console.warn("Native compiler unavailable; using the WebAssembly compiler (slower builds).");
}
const child = spawn(process.execPath, [require.resolve("next/dist/bin/next"), ...process.argv.slice(2)], { stdio: "inherit", env });
child.on("exit", (code) => process.exit(code ?? 1));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
