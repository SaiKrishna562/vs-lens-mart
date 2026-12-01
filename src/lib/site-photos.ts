import "server-only";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";

/* Site photos in public/photos (AI-generated; kept as the final photos,
   developer decision 2026-11-28). Shown in development and production.
   - hero/: the homepage hero slideshow
   - naiv/: Men / Women / Kids frames and sunglasses, for the menus and the
     homepage categories, named like "men-frames.png", plus the Eye care menu cards
   - home/: other homepage photos (our-story: the shop front in Our story) */
const DIR = path.join(process.cwd(), "public", "photos");
const IMAGE = /\.(jpe?g|png|webp)$/i;

/** Every photo in a folder, by name, as public URLs. */
export function sitePhotos(folder: string): string[] {
  try {
    return readdirSync(path.join(DIR, folder)).filter((f) => IMAGE.test(f)).sort().map((f) => `/photos/${folder}/${f}`);
  } catch {
    return [];
  }
}

/** One photo's URL, if the file is there; e.g. sitePhoto("naiv", "men-frames"). */
export function sitePhoto(folder: string, name: string): string | null {
  for (const ext of ["png", "jpg", "jpeg", "webp"]) {
    if (existsSync(path.join(DIR, folder, `${name}.${ext}`))) return `/photos/${folder}/${name}.${ext}`;
  }
  return null;
}

/** The photo for a "Shop for" link: Men → men, Women → woman, Kids → kid. */
export function shopForPhoto(label: string, kind: "frames" | "sunglasses"): string | null {
  const who = ({ Men: "men", Women: "woman", Kids: "kid" } as Record<string, string>)[label];
  return who ? sitePhoto("naiv", `${who}-${kind}`) : null;
}
