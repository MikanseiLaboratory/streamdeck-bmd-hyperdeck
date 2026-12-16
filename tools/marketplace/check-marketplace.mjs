// Checks the plugin and its Marketplace listing against the Elgato publishing rules that can be
// verified from a checkout, without building the binaries.
//
//   node tools/marketplace/check-marketplace.mjs
//
// Rules: https://docs.elgato.com/guidelines/stream-deck/plugins
//        https://docs.elgato.com/guidelines/products
// Exits non-zero on an error, so CI can fail the build.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { loadConfig, root } from "./lib.mjs";

const problems = [];
const warnings = [];
  const notes = [];
  const note = (message) => notes.push(message);

const fail = (message) => problems.push(message);
const warn = (message) => warnings.push(message);

function globSources(dir, extension) {
  if (!existsSync(dir)) return [];
  const found = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...globSources(full, extension));
    else if (entry.name.endsWith(extension)) found.push(full);
  }
  return found;
}

const config = loadConfig();
const manifest = JSON.parse(readFileSync(path.join(config.pluginDir, "manifest.json"), "utf8"));
const uuid = manifest.UUID;
const author = manifest.Author;
const name = manifest.Name;

// ---------------------------------------------------------------- metadata

if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(uuid)) fail(`UUID is not reverse DNS: ${uuid}`);

if (name.length > 30) fail(`Name is ${name.length} characters, the guideline is 30 or fewer: ${name}`);
if (/\bplugin\b/i.test(name)) warn(`Name contains "plugin": ${name}`);
if (author && name.toLowerCase().includes(author.toLowerCase())) fail(`Name repeats the author name: ${name}`);
if (/[!+]/u.test(name)) fail(`Name uses a special character: ${name}`);
if (!/^[A-Z]/.test(name)) warn(`Name does not start with a capital letter: ${name}`);
if (manifest.Name !== config.product) warn(`Manifest name "${manifest.Name}" differs from config product "${config.product}"`);

if (manifest.Category && author && manifest.Category.toLowerCase().includes(author.toLowerCase())) {
  fail(`Category repeats the author name: ${manifest.Category}`);
}

const description = manifest.Description ?? "";
const descriptionDoc = readFileSync(path.join(root, "marketplace/description.md"), "utf8");
const descriptionBlock = (descriptionDoc.split(/^---\s*$/m)[1] ?? "").trim().replace(/\r\n/g, "\n");
if (descriptionBlock !== description.replace(/\r\n/g, "\n")) fail("marketplace/description.md does not match manifest.Description");
if (description.length < 250) fail(`Description is ${description.length} characters, 250 or more is required`);
if (description.length > 1500) fail(`Description is ${description.length} characters, 1500 is the limit`);
if (!/requirements?:/i.test(description)) warn("Description does not list the requirements");

// ---------------------------------------------------------------- DRM

// DRM needs SDKVersion 3 and Stream Deck 6.9+; the manifest must not be read at runtime, and the
// files shipped in the plugin must stay untouched.
const minimum = manifest.Software?.MinimumVersion ?? "";
const [minimumMajor, minimumMinor] = minimum.split(".").map(Number);
if (manifest.SDKVersion !== 3) {
  warn(`SDKVersion is ${manifest.SDKVersion}; DRM protection requires 3`);
} else if (minimumMajor < 6 || (minimumMajor === 6 && minimumMinor < 9)) {
  fail(`DRM needs Stream Deck 6.9 or later, manifest says ${minimum}`);
}

const runtimeSources = [
  ...globSources(path.join(root, "crates"), ".rs"),
  ...globSources(path.join(root, "src"), ".rs"),
  ...globSources(path.join(root, "pi/src"), ".ts"),
  ...globSources(path.join(root, "pi/src"), ".tsx"),
];
for (const file of runtimeSources) {
  if (file.includes(`${path.sep}tests${path.sep}`) || file.endsWith("typegen.rs")) continue;
  const lines = readFileSync(file, "utf8").split(/\r?\n/);
  lines.forEach((line, index) => {
    if (/\bmanifest\.json\b/.test(line) && !line.trimStart().startsWith("//")) {
      fail(`plugin reads manifest.json at runtime (DRM forbids it): ${path.relative(root, file)}:${index + 1}`);
    }
  });
}

// ---------------------------------------------------------------- images

function pngSize(file) {
  const header = readFileSync(file).subarray(0, 24);
  if (header.toString("ascii", 1, 4) !== "PNG") return null;
  return { width: header.readUInt32BE(16), height: header.readUInt32BE(20) };
}

function expectImage(label, relative, expected) {
  const file = path.join(config.pluginDir, relative);
  if (!existsSync(file)) {
    fail(`${label}: missing ${relative}`);
    return;
  }
  const size = pngSize(file);
  if (!size) fail(`${label}: ${relative} is not a PNG`);
  else if (size.width !== expected || size.height !== expected) {
    fail(`${label}: ${relative} is ${size.width}x${size.height}, expected ${expected}x${expected}`);
  }
}

expectImage("Icon", `${manifest.Icon}.png`, 256);
expectImage("Icon @2x", `${manifest.Icon}@2x.png`, 512);
expectImage("CategoryIcon", `${manifest.CategoryIcon}.png`, 28);
expectImage("CategoryIcon @2x", `${manifest.CategoryIcon}@2x.png`, 56);

const seen = new Set();
for (const action of manifest.Actions) {
  if (!action.UUID.startsWith(`${uuid}.`)) fail(`Action UUID is not prefixed with the plugin UUID: ${action.UUID}`);
  if (action.Name.length > 30) warn(`Action name is longer than 30 characters: ${action.Name}`);

  const hidden = action.VisibleInActionsList === false;
  if (!hidden && seen.has(action.Icon)) fail(`Action icon is shared by more than one visible action: ${action.Icon}`);
  if (!hidden) seen.add(action.Icon);

  if (!action.Icon || !existsSync(path.join(config.pluginDir, `${action.Icon}.png`))) {
    fail(`Action icon missing for ${action.UUID}: ${action.Icon}`);
    continue;
  }
  expectImage(`Action icon (${action.UUID})`, `${action.Icon}.png`, 20);
  expectImage(`Action icon @2x (${action.UUID})`, `${action.Icon}@2x.png`, 40);

  for (const state of action.States ?? []) {
    const file = path.join(config.pluginDir, state.Image);
    if (!existsSync(file) && !existsSync(`${file}.png`) && !existsSync(`${file}.svg`)) {
      fail(`State image missing for ${action.UUID}: ${state.Image}`);
    }
  }
}

const visible = manifest.Actions.filter((action) => action.VisibleInActionsList !== false);
if (visible.length > 30) if (visible.length > 30) note(`${visible.length} actions are visible. The 2-30 range is a Recommendation under "Grouping" in the plugin guidelines, and the same section also suggests splitting actions, so a device with many functions may exceed it on purpose.`);

// ---------------------------------------------------------------- listing

const listingFiles = [
  ["app icon", "app-icon-288.png", 288, 288],
  ["thumbnail", "thumbnail-1920x960.png", 1920, 960],
  ...config.gallery.map((g, index) => [
    `gallery ${index + 1}`,
    `gallery-${index + 1}-${g.slug}-1920x960.png`,
    1920,
    960,
  ]),
];

for (const [label, file, width, height] of listingFiles) {
  const full = path.join(config.outDir, file);
  if (!existsSync(full)) {
    fail(`Marketplace ${label} missing: marketplace/${file}`);
    continue;
  }
  const size = pngSize(full);
  if (!size) fail(`Marketplace ${label} is not a PNG: ${file}`);
  else if (size.width !== width || size.height !== height) {
    fail(`Marketplace ${label} is ${size.width}x${size.height}, expected ${width}x${height}: ${file}`);
  }
}

for (const doc of ["description.md", "release-notes.md", "submission.md"]) {
  if (!existsSync(path.join(config.outDir, doc))) fail(`Marketplace document missing: marketplace/${doc}`);
}

// ---------------------------------------------------------------- report

if (notes.length) {

  console.log("Notes");
  for (const message of notes) console.log(`  - ${message}`);

}

if (warnings.length) {
  console.log("Warnings");
  for (const message of warnings) console.log(`  - ${message}`);
}
if (problems.length) {
  console.log("Errors");
  for (const message of problems) console.log(`  - ${message}`);
  process.exit(1);
}
console.log(`${config.product}: manifest and Marketplace assets look good (${visible.length} visible actions, ${description.length} description characters)`);
