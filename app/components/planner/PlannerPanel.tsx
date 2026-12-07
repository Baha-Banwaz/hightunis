"use client";

// Placeholder until the full panel lands (Phase 4). Kept as a real dialog so
// the hero bar can be exercised end to end.
export default function PlannerPanel({
  isOpen,
  onClose,
  request,
}: {
  isOpen: boolean;
  onClose: () => void;
  request: { text: string; id: number } | null;
}) {
  if (!isOpen) return null;
  return (
    <div role="dialog" aria-modal="true" aria-label="Trip planner" className="fixed inset-0 z-[90] bg-white p-8">
      <p className="text-[11px] font-bold uppercase tracking-[2px]">Trip planner</p>
      <p className="mt-6 text-lg">{request?.text}</p>
      <button type="button" onClick={onClose} className="mt-8 bg-black text-white px-6 py-3 text-[11px] font-bold uppercase tracking-[3px]">
        Close
      </button>
    </div>
  );
}
