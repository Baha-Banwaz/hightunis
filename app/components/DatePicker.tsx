"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useLocale } from "./LocaleProvider";
import { DATE_TEXT } from "@/lib/i18n/text/stay";
import type { Locale } from "@/lib/i18n/locales";

function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** "05 Jun 2026" / "05 juin 2026". */
export function formatDate(date: Date | null, locale: Locale = "en") {
  if (!date) return "";
  return `${String(date.getDate()).padStart(2, "0")} ${DATE_TEXT[locale].short[date.getMonth()]} ${date.getFullYear()}`;
}

export default function DatePicker({
  id,
  label,
  value,
  onChange,
  minDate,
  isDateDisabled,
  invalid = false,
  describedBy,
}: {
  /** Ties the visible label to the trigger, so the field has an accessible name. */
  id: string;
  label: string;
  value: Date | null;
  onChange: (date: Date) => void;
  minDate?: Date | null;
  isDateDisabled?: (date: Date) => boolean;
  invalid?: boolean;
  describedBy?: string;
}) {
  const locale = useLocale();
  const text = DATE_TEXT[locale];
  const MONTHS = text.months;
  const [open, setOpen] = useState(false);
  const [viewDate, setViewDate] = useState<Date>(() => value ?? new Date());
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    // Escape closes the calendar and puts focus back on the trigger, so a
    // keyboard user is never left inside a panel with no way out.
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onClickOutside);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClickOutside);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  // Monday-first offset for the 1st of the month
  const firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7;
  const today = startOfDay(new Date());
  const floor = minDate ? startOfDay(minDate) : today;

  const isDisabled = (day: number) => {
    const date = startOfDay(new Date(year, month, day));
    return date < floor || (isDateDisabled?.(date) ?? false);
  };
  const isSelected = (day: number) =>
    !!value &&
    value.getFullYear() === year &&
    value.getMonth() === month &&
    value.getDate() === day;

  return (
    <div
      ref={containerRef}
      className={`relative flex flex-col border-b pb-4 ${invalid ? "border-red-700" : "border-black"}`}
    >
      <label htmlFor={id} className="text-[10px] font-bold uppercase tracking-[3px] text-black/60 mb-2">
        {label}
      </label>
      <button
        id={id}
        ref={triggerRef}
        type="button"
        onClick={() => {
          setViewDate(value ?? new Date());
          setOpen(!open);
        }}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-describedby={describedBy}
        className={`text-left bg-transparent font-bold uppercase tracking-widest text-sm ${
          value ? "text-black" : "text-black/60"
        }`}
      >
        {value ? formatDate(value, locale) : text.select}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={text.calendar(label)}
          className="absolute top-full left-0 right-0 z-30 mt-2 bg-white border-2 border-black p-4 shadow-[6px_6px_0_0_#000]"
        >
          {/* Month header */}
          <div className="flex items-center justify-between mb-4">
            <button
              type="button"
              onClick={() => setViewDate(new Date(year, month - 1, 1))}
              className="w-8 h-8 flex items-center justify-center border border-black hover:bg-black hover:text-white transition-colors"
              aria-label={text.previousMonth}
            >
              <ChevronLeft size={14} />
            </button>
            <span className="text-[11px] font-black uppercase tracking-[2px]">
              {`${MONTHS[month]} ${year}`}
            </span>
            <button
              type="button"
              onClick={() => setViewDate(new Date(year, month + 1, 1))}
              className="w-8 h-8 flex items-center justify-center border border-black hover:bg-black hover:text-white transition-colors"
              aria-label={text.nextMonth}
            >
              <ChevronRight size={14} />
            </button>
          </div>

          {/* Weekday row */}
          <div className="grid grid-cols-7 mb-2">
            {text.weekdays.map((d) => (
              <span key={d} className="text-center text-[9px] font-bold uppercase tracking-widest text-black/60">
                {d}
              </span>
            ))}
          </div>

          {/* Days */}
          <div className="grid grid-cols-7 gap-y-1">
            {Array.from({ length: firstWeekday }).map((_, i) => (
              <span key={`pad-${i}`} />
            ))}
            {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
              const disabled = isDisabled(day);
              const selected = isSelected(day);
              return (
                <button
                  key={day}
                  type="button"
                  disabled={disabled}
                  aria-label={`${day} ${MONTHS[month]} ${year}`}
                  aria-pressed={selected}
                  onClick={() => {
                    onChange(new Date(year, month, day));
                    setOpen(false);
                    triggerRef.current?.focus();
                  }}
                  className={`aspect-square text-xs font-bold flex items-center justify-center transition-colors ${
                    selected
                      ? "bg-black text-white"
                      : disabled
                      ? "text-black/20 cursor-not-allowed"
                      : "text-black hover:bg-black hover:text-white"
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
