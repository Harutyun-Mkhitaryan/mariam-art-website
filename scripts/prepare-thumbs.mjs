import { mkdir, readFile, writeFile, stat } from "node:fs/promises";
import sharp from "sharp";

const base = new URL("../public/assets/artworks/", import.meta.url);
const data = JSON.parse(
  await readFile(new URL("../src/data/artworks.json", import.meta.url), "utf8"),
);
await mkdir(new URL("thumbs/", base), { recursive: true });
for (const { images } of data.items) {
  if (!images?.main) continue;
  const src = new URL(images.main, base);
  const original = await stat(src);
  for (const width of [360, 720]) {
    const target = new URL("thumbs/" + width + "-" + images.main, base);
    const existing = await stat(target).catch(() => null);
    if (existing && existing.mtimeMs >= original.mtimeMs) continue;
    const image = sharp(await readFile(src));
    const buffer = await image
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: 84 })
      .toBuffer();
    await writeFile(target, buffer);
  }
}
