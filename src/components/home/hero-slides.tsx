"use client";

/* Home hero photos as a slow cross-fade (developer decision 2026-10-25; the
   signed-off mockup has one still photo). Fades only, every 6 s, with a pause
   button and dots; one still photo with reduced motion. Only the first photo
   loads straight away. The photos are in public/photos/hero. */
import Image from "next/image";
import { useEffect, useState, type CSSProperties } from "react";
import { Icon } from "@/components/site/icons";

const EVERY_MS = 6000;

/* Phones only (pages.css): the part of each photo to show, as fractions of the photo.
   w: width shown; x, y: the point placed in the middle, 40% down. The height shown is
   at most 0.9 of the width, so keep y * photo height >= 0.36 w and (1 - y) * height >= 0.54 w
   (in pixels), or a gap shows. A photo not listed here just fills the box. */
const PHONE_CROP: Record<string, { w: number; x: number; y: number }> = {
  "hero-1": { w: 0.56, x: 0.682, y: 0.41 },
  "hero-2": { w: 0.53, x: 0.691, y: 0.49 },
  "hero-3": { w: 0.52, x: 0.664, y: 0.335 },
  "hero-4": { w: 0.56, x: 0.694, y: 0.41 },
  "hero-5": { w: 0.54, x: 0.73, y: 0.496 },
};
const cropOf = (src: string) => PHONE_CROP[src.replace(/^.*\/|\.[^.]+$/g, "")];

export function HeroSlides({ srcs }: { srcs: string[] }) {
  const [shown, setShown] = useState(0);
  const [paused, setPaused] = useState(false);
  const [still, setStill] = useState(true); // reduced motion, until the browser says otherwise

  useEffect(() => {
    const mq = matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setStill(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (paused || still || srcs.length < 2) return;
    const t = setTimeout(() => setShown((i) => (i + 1) % srcs.length), EVERY_MS);
    return () => clearTimeout(t);
  }, [shown, paused, still, srcs.length]);

  const current = still ? 0 : shown;
  return (
    <>
      <div className="hero__media" aria-hidden="true">
        {srcs.map((src, i) => {
          const crop = cropOf(src);
          return (
            <Image key={src} className={`hero__slide${i === current ? " is-on" : ""}${crop ? " has-crop" : ""}`} src={src} alt="" fill
              style={crop && ({ "--crop-w": crop.w, "--crop-x": crop.x, "--crop-y": crop.y } as CSSProperties)}
              sizes="(min-width: 768px) 62vw, 220vw" priority={i === 0} />
          );
        })}
      </div>
      {!still && srcs.length > 1 && (
        <div className="hero__ctl" role="group" aria-label="Hero photos">
          {srcs.map((src, i) => (
            <button key={src} className="quote__dot" type="button" aria-label={`Photo ${i + 1}`} aria-current={i === shown} onClick={() => setShown(i)} />
          ))}
          <button className="quote__pause" type="button" aria-label={paused ? "Play photos" : "Pause photos"} onClick={() => setPaused(!paused)}>
            <Icon name={paused ? "play" : "pause"} />
          </button>
        </div>
      )}
    </>
  );
}
