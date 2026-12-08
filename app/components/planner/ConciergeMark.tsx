/**
 * The AI concierge's small mark: a four-point star with a smaller one beside
 * it, drawn in the current text colour. It twinkles slowly (the global
 * reduced-motion rule stops that). Decorative: always aria-hidden.
 */
export default function ConciergeMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path
        className="mark-twinkle"
        d="M10 2.5c.5 4.6 2.4 6.6 7 7.5-4.6.9-6.5 2.9-7 7.5-.5-4.6-2.4-6.6-7-7.5 4.6-.9 6.5-2.9 7-7.5Z"
      />
      <path
        className="mark-twinkle mark-twinkle-late"
        d="M18.5 14c.25 2.2 1.1 3.1 3.3 3.5-2.2.4-3.05 1.3-3.3 3.5-.25-2.2-1.1-3.1-3.3-3.5 2.2-.4 3.05-1.3 3.3-3.5Z"
      />
    </svg>
  );
}
