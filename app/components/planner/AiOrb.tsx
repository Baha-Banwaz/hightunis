"use client";

import { useEffect, useRef } from "react";
import { useReducedMotion } from "framer-motion";

/*
 * The clip: a glass sphere turning on black, cropped to the sphere, 256px
 * square, with its last 0.6s crossfaded into its first so it loops without a
 * jump. Made from the 1600x1200 source with:
 *
 *   F="[0:v]crop=640:640:481:284,scale=256:256:flags=lanczos,setsar=1,split[a][b];\
 *      [a]trim=start=0.6,setpts=PTS-STARTPTS[main];[b]trim=end=0.6,setpts=PTS-STARTPTS[head];\
 *      [main][head]xfade=transition=fade:duration=0.6:offset=7.12,format=yuv420p[v]"
 *   ffmpeg -i source.mp4 -filter_complex "$F" -map "[v]" -an -c:v libvpx-vp9 -b:v 0 -crf 36 -row-mt 1 orb.webm
 *   ffmpeg -i source.mp4 -filter_complex "$F" -map "[v]" -an -c:v libx264 -preset slow -crf 26 -movflags +faststart orb.mp4
 *   ffmpeg -i orb.mp4 -frames:v 1 -c:v libwebp -quality 85 orb.webp
 *   ffmpeg -ss 4.75 -i orb.mp4 -frames:v 1 -c:v libwebp -quality 85 orb-still.webp
 *
 * (offset = source length 8.32s - 2 x 0.6s.)
 */
const WEBM = "/planner/orb.webm";
const MP4 = "/planner/orb.mp4";
/** The first frame: the video's poster, so playback starts without a jump. */
const POSTER = "/planner/orb.webp";
/** The brightest frame (4.75s in): the still for tiny orbs and Reduce Motion. */
const STILL = "/planner/orb-still.webp";

/** Below this size the turning is too small to see: a still image is used. */
const STILL_BELOW = 24;

/**
 * The AI concierge's mark: a turning glass sphere, faster while the
 * concierge is working. Decorative: always aria-hidden.
 *
 * Size it with `size` (px) or with width and height classes. Orbs under 24px
 * and every orb under Reduce Motion show a still frame. A playing orb pauses
 * while it is off screen. Where a browser will not autoplay (iPhone Low
 * Power Mode), the poster frame simply stays.
 */
export default function AiOrb({ size, busy = false, className = "" }: { size?: number; busy?: boolean; className?: string }) {
  const reduceMotion = useReducedMotion();
  const still = reduceMotion || (size !== undefined && size < STILL_BELOW);
  const videoRef = useRef<HTMLVideoElement>(null);

  // Faster while busy. defaultPlaybackRate too: a (re)load resets the rate to it.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const rate = busy ? 1.8 : 1;
    video.defaultPlaybackRate = rate;
    video.playbackRate = rate;
  }, [busy, still]);

  // Only decode while on screen.
  useEffect(() => {
    const video = videoRef.current;
    if (!video || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) video.play().catch(() => {});
      else video.pause();
    });
    observer.observe(video);
    return () => observer.disconnect();
  }, [still]);

  return (
    <span aria-hidden="true" data-busy={busy} className={`ai-orb ${className}`} style={size ? { width: size, height: size } : undefined}>
      {still ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={STILL} alt="" decoding="async" />
      ) : (
        <video ref={videoRef} autoPlay muted loop playsInline preload="auto" poster={POSTER} disablePictureInPicture tabIndex={-1}>
          <source src={WEBM} type="video/webm" />
          <source src={MP4} type="video/mp4" />
        </video>
      )}
    </span>
  );
}
