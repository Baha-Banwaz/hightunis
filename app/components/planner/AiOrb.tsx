/**
 * The AI concierge's mark: an iridescent bubble that drifts, and spins faster
 * while the concierge is working. Pure CSS (.ai-orb in globals.css), so it
 * costs nothing to render anywhere. Decorative: always aria-hidden.
 *
 * Size it with `size` (px) or with width and height classes.
 */
export default function AiOrb({ size, busy = false, className = "" }: { size?: number; busy?: boolean; className?: string }) {
  return (
    <span
      aria-hidden="true"
      data-busy={busy}
      className={`ai-orb ${className}`}
      style={size ? { width: size, height: size } : undefined}
    />
  );
}
