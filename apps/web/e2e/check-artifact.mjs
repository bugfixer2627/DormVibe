import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../dist-demo/", import.meta.url));
const notices = ["DORMVIBE_LICENSE.txt", "THIRD_PARTY_NOTICES.txt"];
const forbidden = /(?:minimax|VITE_API_BASE_URL|localhost:8000|\/auth\/(?:login|guest|register|refresh)|\/transform-room|dormvibe\.auth|dormvibe\.profile)/i;
const files = await readdir(root, { recursive: true, withFileTypes: true });
const inventory = [];
for (const entry of files) {
  if (entry.isDirectory()) continue;
  assert(entry.isFile());
  const file = path.join(entry.parentPath, entry.name);
  const relative = path.relative(root, file).replaceAll("\\", "/");
  assert(relative === "index.html" || notices.includes(relative) || /^assets\/[\w.-]+\.(?:css|js)$/.test(relative), relative);
  assert(!forbidden.test(await readFile(file, "utf8")), `Backend or account marker in ${relative}`);
  inventory.push(relative);
}
assert(inventory.includes("index.html") && inventory.some(file => file.endsWith(".js")));
for (const notice of notices) {
  assert(inventory.includes(notice), `The standalone output must include ${notice}.`);
}
assert.deepEqual(
  await readFile(path.join(root, "DORMVIBE_LICENSE.txt")),
  await readFile(new URL("../../../LICENSE", import.meta.url)),
  "The standalone DormVibe licence must match the repository licence.",
);
console.log(inventory.sort().join("\n"));
