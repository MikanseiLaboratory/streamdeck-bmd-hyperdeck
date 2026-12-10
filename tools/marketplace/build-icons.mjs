// Generates the Stream Deck icon set from the glyphs the plugin already draws on keys.
//
//   node tools/marketplace/build-icons.mjs
//
// Outputs into the plugin's images directory:
//   plugin.png / plugin@2x.png        256 / 512  coloured, plugin icon
//   category.png / category@2x.png     28 /  56  monochrome, category icon
//   actions/<slug>.png / @2x.png       20 /  40  monochrome, action list icon
//   keys/<slug>.svg                    144       default key face
//
// Requires `sharp` (see tools/marketplace/package.json).

import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import {
  categoryMark,
  glyphMarkup,
  loadConfig,
  parseActionKinds,
  parseGlyphs,
  pluginIconSvg,
  root,
  slug,
} from "./lib.mjs";

const KEY_BG = "#1b1f27";

function actionIconSvg(glyph) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">${glyphMarkup(glyph)}</svg>`;
}

function keyFaceSvg(glyph) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144"><rect width="144" height="144" rx="18" fill="${KEY_BG}"/>${glyphMarkup(glyph, { x: 40, y: 40 })}</svg>`;
}

function categoryIconSvg(mark) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">${categoryMark(mark)}</svg>`;
}

async function writePng(svg, file, size) {
  await sharp(Buffer.from(svg), { density: 384 })
    .resize(size, size, { fit: "contain" })
    .png({ compressionLevel: 9 })
    .toFile(file);
}

async function main() {
  const config = loadConfig();
  const glyphs = parseGlyphs(path.join(root, config.render));
  const actionKinds = parseActionKinds(path.join(root, config.actions));
  const { imagesDir } = config;

  const actionsDir = path.join(imagesDir, "actions");
  const keysDir = path.join(imagesDir, "keys");
  rmSync(actionsDir, { recursive: true, force: true });
  rmSync(keysDir, { recursive: true, force: true });
  mkdirSync(actionsDir, { recursive: true });
  mkdirSync(keysDir, { recursive: true });

  const written = new Set();
  for (const [uuid, kind] of actionKinds) {
    const glyph = glyphs.get(kind);
    if (!glyph) throw new Error(`no glyph for ActionKind::${kind} (${uuid})`);
    const name = slug(kind);
    if (written.has(name)) continue;
    written.add(name);
    await writePng(actionIconSvg(glyph), path.join(actionsDir, `${name}.png`), 20);
    await writePng(actionIconSvg(glyph), path.join(actionsDir, `${name}@2x.png`), 40);
    writeFileSync(path.join(keysDir, `${name}.svg`), keyFaceSvg(glyph));
  }

  await writePng(categoryIconSvg(config.mark), path.join(imagesDir, "category.png"), 28);
  await writePng(categoryIconSvg(config.mark), path.join(imagesDir, "category@2x.png"), 56);
  await writePng(pluginIconSvg(config.mark, config.accent), path.join(imagesDir, "plugin.png"), 256);
  await writePng(pluginIconSvg(config.mark, config.accent), path.join(imagesDir, "plugin@2x.png"), 512);

  console.log(`${written.size} action icons, category icon and plugin icon for ${config.product}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
