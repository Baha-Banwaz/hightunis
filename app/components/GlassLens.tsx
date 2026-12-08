"use client";

import { useEffect, useState, type RefObject } from "react";

/*
 * Lensing for a capsule (or rounded rectangle) of glass. Liquid Glass "bends and concentrates light
 * from the content behind it instead of scattering it like a blur": near its
 * rim, what is behind the glass is pulled in and magnified, as through the
 * edge of a lens.
 *
 * On the web that is an SVG displacement filter used as a backdrop-filter.
 * Only Chromium renders url() filters in backdrop-filter; Safari and Firefox
 * would drop the whole declaration and lose the blur too, so the lens is
 * only switched on in Chromium (useLensSupport) and the others keep the
 * plain frosted pane and the CSS edge.
 *
 * The displacement map is drawn for the element's real size: for each pixel
 * inside the bezel, an offset pointing in from the rim that grows towards
 * the rim (red = x, green = y, 128 = no offset).
 */

const BEZEL = 20; // px of rim that bends light
export const LENS_SCALE = 56; // largest offset, in px, is half of this

function capsuleMap(width: number, height: number, radius = height / 2): string {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  const image = ctx.createImageData(width, height);
  // A capsule, or a rounded rectangle when the shape is taller than its radius.
  const r = Math.min(radius, height / 2, width / 2);
  const bezel = Math.min(BEZEL, r * 0.8);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      // Distance to the shape's inner rectangle, then to its rim.
      const cx = Math.min(Math.max(x + 0.5, r), width - r);
      const cy = Math.min(Math.max(y + 0.5, r), height - r);
      const vx = x + 0.5 - cx;
      const vy = y + 0.5 - cy;
      const len = Math.hypot(vx, vy) || 1;
      const toRim = r - len;
      let dx = 0;
      let dy = 0;
      if (toRim >= 0 && toRim < bezel) {
        // Strongest at the rim, easing to nothing at the bezel's inner edge.
        const s = (1 - toRim / bezel) ** 2;
        dx = (-vx / len) * s;
        dy = (-vy / len) * s;
      }
      const i = (y * width + x) * 4;
      image.data[i] = 128 + dx * 127;
      image.data[i + 1] = 128 + dy * 127;
      image.data[i + 2] = 128;
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas.toDataURL();
}

/** True in Chromium browsers, which render SVG filters in backdrop-filter. */
export function useLensSupport(): boolean {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    // iOS browsers are all WebKit (their UA says CriOS, EdgiOS, …), so this
    // is desktop and Android Chrome, Edge, Opera, Arc, Brave.
    const frame = requestAnimationFrame(() => setOk(/\bChrome\/\d+/.test(navigator.userAgent)));
    return () => cancelAnimationFrame(frame);
  }, []);
  return ok;
}

/** The SVG filter, redrawn whenever the element changes size. */
export default function GlassLens({
  id,
  target,
  enabled,
  radius,
}: {
  id: string;
  target: RefObject<HTMLElement | null>;
  enabled: boolean;
  /** Corner radius in px; a capsule when left out. */
  radius?: number;
}) {
  const [map, setMap] = useState<{ href: string; width: number; height: number } | null>(null);

  useEffect(() => {
    const el = target.current;
    if (!enabled || !el) return;
    const draw = () => {
      const width = Math.round(el.offsetWidth);
      const height = Math.round(el.offsetHeight);
      if (width > 0 && height > 0) setMap({ href: capsuleMap(width, height, radius), width, height });
    };
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(el);
    return () => observer.disconnect();
  }, [enabled, target, radius]);

  if (!enabled || !map) return null;
  return (
    <svg aria-hidden="true" width="0" height="0" className="absolute pointer-events-none">
      <filter id={id} x="0" y="0" width={map.width} height={map.height} filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
        <feImage href={map.href} x="0" y="0" width={map.width} height={map.height} preserveAspectRatio="none" result="map" />
        <feDisplacementMap in="SourceGraphic" in2="map" scale={LENS_SCALE} xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </svg>
  );
}
