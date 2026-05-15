import { mkdir, readdir, copyFile, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(scriptDir, "..");
const srcDir = path.join(rootDir, "node_modules", "onnxruntime-web", "dist");
const destDir = path.join(rootDir, "public", "ort");
const srcDestDir = path.join(rootDir, "src", "ort");
const embeddedDir = path.join(rootDir, "src", "embedded");
const modelsDir = path.join(rootDir, "public", "models");

async function copyWasmAssets() {
  await mkdir(destDir, { recursive: true });
  await mkdir(srcDestDir, { recursive: true });
  await mkdir(embeddedDir, { recursive: true });
  const files = await readdir(srcDir);
  const wasmFiles = files.filter((name) => name.startsWith("ort-wasm"));

  if (!wasmFiles.length) {
    throw new Error("No ort-wasm assets found in node_modules/onnxruntime-web/dist.");
  }

  await Promise.all(
    wasmFiles.map(async (name) => {
      const src = path.join(srcDir, name);
      const dest = path.join(destDir, name);
      const srcDest = path.join(srcDestDir, name);
      await copyFile(src, dest);
      await copyFile(src, srcDest);
    })
  );

  const wasmBinary = await readFile(
    path.join(srcDir, "ort-wasm-simd-threaded.jsep.wasm")
  );
  await writeFile(
    path.join(embeddedDir, "ort-wasm-simd-threaded.jsep.wasm.base64"),
    wasmBinary.toString("base64")
  );

  const stage1Model = await readFile(path.join(modelsDir, "stage1_best_model.onnx"));
  await writeFile(
    path.join(embeddedDir, "stage1_best_model.onnx.base64"),
    stage1Model.toString("base64")
  );

  const stage2Model = await readFile(path.join(modelsDir, "stage2_best_model.onnx"));
  await writeFile(
    path.join(embeddedDir, "stage2_best_model.onnx.base64"),
    stage2Model.toString("base64")
  );
}

copyWasmAssets().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
