/**
 * The AI concierge's mark: a small sphere of Mediterranean blue liquid that
 * swirls, faster while the concierge is working. Pure CSS (.ai-orb in
 * globals.css), so it costs nothing to render anywhere. Decorative: always
 * aria-hidden.
 *
 * Size it with `size` (px) or with width and height classes.
 */
export default function AiOrb({ size, busy = false, className = "" }: { size?: number; busy?: boolean; className?: string }) {
  return (
    <span aria-hidden="true" data-busy={busy} className={`ai-orb ${className}`} style={size ? { width: size, height: size } : undefined}>
      <span className="ai-orb__swirl">
        <span className="ai-orb__blob ai-orb__blob--navy" />
        <span className="ai-orb__blob ai-orb__blob--cobalt" />
        <span className="ai-orb__blob ai-orb__blob--sky" />
        <span className="ai-orb__blob ai-orb__blob--white" />
      </span>
    </span>
  );
}
