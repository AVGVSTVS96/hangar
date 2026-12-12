import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

import { strToU8, zipSync } from "fflate";

const id = "test.flight";

const ipa = (build: number) =>
  zipSync({
    "Payload/Test.app/Info.plist": strToU8(`<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>${id}</string>
<key>CFBundleName</key><string>Test</string>
<key>CFBundleShortVersionString</key><string>1.0</string>
<key>CFBundleVersion</key><string>${build}</string>
<key>CFBundleURLTypes</key><array><dict><key>CFBundleURLSchemes</key>
<array><string>${id}-${build}</string></array></dict></array>
</dict></plist>`),
  });

await test("retrying a publish preserves rollback, and retrying a targeted rollback stays put", async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), "hangar-"));
  t.after(async () => {
    await rm(dir, { recursive: true, force: true });
  });
  process.env.HANGAR_DIR = dir;
  const { getApp, put, rollback } = await import("./store.ts");
  const file = path.join(dir, "test.ipa");
  await writeFile(file, ipa(804));
  await put(file, "first");
  await writeFile(file, ipa(807));
  const published = await put(file, "second");
  assert.deepEqual(await put(file, "retry"), published);
  await assert.rejects(rollback(id, 798));
  assert.equal((await getApp(id))?.build, 807);
  assert.equal((await rollback(id, 804)).to.build, 804);
  assert.equal((await rollback(id, 804)).to.build, 804);
  assert.equal((await rollback(id)).to.build, 807);
});
