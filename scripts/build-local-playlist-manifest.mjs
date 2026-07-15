#!/usr/bin/env node

import { createHash, randomUUID } from "node:crypto";
import { createReadStream, readdirSync, statSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

const [sourceArg, titleArg, outputArg] = process.argv.slice(2);
if (!sourceArg || !titleArg || !outputArg) {
  console.error("Usage: build-local-playlist-manifest.mjs SOURCE_DIR TITLE OUTPUT_JSON");
  process.exit(2);
}

const source = resolve(sourceArg);
const output = resolve(outputArg);
const collator = new Intl.Collator("zh-Hant", { numeric: true, sensitivity: "base" });
const files = readdirSync(source, { withFileTypes: true })
  .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith(".mp3"))
  .map((entry) => entry.name)
  .sort(collator.compare);

if (files.length === 0) {
  console.error(`No MP3 files found in ${source}`);
  process.exit(1);
}

function sha256(path) {
  return new Promise((resolveHash, reject) => {
    const hash = createHash("sha256");
    const stream = createReadStream(path);
    stream.on("error", reject);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("end", () => resolveHash(hash.digest("hex")));
  });
}

function durationSeconds(path) {
  const result = spawnSync("ffprobe", [
    "-v", "error",
    "-show_entries", "format=duration",
    "-of", "default=noprint_wrappers=1:nokey=1",
    path
  ], { encoding: "utf8" });
  if (result.status !== 0) {
    throw new Error(`ffprobe failed for ${basename(path)}: ${result.stderr.trim()}`);
  }
  const duration = Number.parseFloat(result.stdout.trim());
  if (!Number.isFinite(duration) || duration <= 0) throw new Error(`Invalid duration for ${basename(path)}`);
  return duration;
}

const playlistId = randomUUID();
const tracks = [];
for (const [position, fileName] of files.entries()) {
  const path = join(source, fileName);
  tracks.push({
    mediaAssetId: randomUUID(),
    mediaVersionId: randomUUID(),
    title: fileName.replace(/\.mp3$/i, ""),
    fileName,
    sizeBytes: statSync(path).size,
    sha256: await sha256(path),
    durationSeconds: durationSeconds(path),
    position
  });
}

writeFileSync(output, `${JSON.stringify({ playlistId, title: titleArg, shuffle: false, tracks }, null, 2)}\n`, { flag: "wx" });
process.stdout.write(`${playlistId}\n`);
