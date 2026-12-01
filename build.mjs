import { build } from "esbuild";
import { GasPlugin } from "esbuild-gas-plugin";
import { copyFile, mkdir } from "node:fs/promises";

const outDir = "dist";

async function run() {
  await mkdir(outDir, { recursive: true });
  await build({
    entryPoints: ["src/main.ts"],
    bundle: true,
    format: "iife",
    target: "es2020",
    outfile: `${outDir}/main.js`,
    plugins: [GasPlugin],
  });
  await copyFile("appsscript.json", `${outDir}/appsscript.json`);
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});