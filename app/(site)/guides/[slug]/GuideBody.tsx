import Link from "next/link";
import { Fragment } from "react";
import { brandSafe } from "@/app/components/Brand";
import StayMiniCard from "@/app/components/StayMiniCard";
import type { StayCardItem } from "@/lib/hotels/queries";
import { stayLinksIn, type GuideBodyBlock, type GuideSpan } from "@/lib/guides/region-guides";
import { localePath, type Locale } from "@/lib/i18n/locales";
import { GUIDES_TEXT } from "@/lib/i18n/text/guides";

// A guide's text, block by block, in the journal's editorial style. Links to
// our own pages are site links (to the French page on /fr, when there is
// one); under each list of stays, small cards of those stays.

const LINK = "text-black border-b border-black hover:opacity-50 transition-opacity";
export const TEXT = "text-lg md:text-xl font-medium leading-[1.7] text-black/80";

export function Spans({ spans, locale = "en" }: { spans: GuideSpan[]; locale?: Locale }) {
  return spans.map((s, i) =>
    s.href ? (
      s.href.startsWith("/") ? (
        <Link key={i} href={localePath(locale, s.href)} className={`${LINK} font-bold`}>
          {brandSafe(s.text)}
        </Link>
      ) : (
        <a key={i} href={s.href} target="_blank" rel="noopener noreferrer" className={LINK}>
          {brandSafe(s.text)}
        </a>
      )
    ) : s.bold ? (
      <strong key={i} className="font-bold text-black">
        {brandSafe(s.text)}
      </strong>
    ) : (
      <Fragment key={i}>{brandSafe(s.text)}</Fragment>
    ),
  );
}

function Table({ head, rows, label, locale }: { head: GuideSpan[][]; rows: GuideSpan[][][]; label: string; locale: Locale }) {
  return (
    // Scrolls sideways on a phone rather than squeezing five columns; it can
    // take focus so a keyboard can scroll it too.
    <div role="region" aria-label={label} tabIndex={0} className="overflow-x-auto -mx-6 px-6 md:mx-0 md:px-0 my-10 focus:outline-2 focus:outline-black">
      <table className="w-full min-w-[640px] text-left border-collapse">
        <thead>
          <tr className="border-b-2 border-black">
            {head.map((cell, i) => (
              <th key={i} scope="col" className="py-3 pr-6 text-[10px] font-bold uppercase tracking-[2px] text-black/60 align-bottom">
                <Spans spans={cell} locale={locale} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, r) => (
            <tr key={r} className="border-b border-black/15">
              {row.map((cell, c) =>
                c === 0 ? (
                  <th key={c} scope="row" className="w-36 md:w-44 py-4 pr-6 align-top text-base font-black uppercase tracking-tight text-black">
                    <Spans spans={cell} locale={locale} />
                  </th>
                ) : (
                  <td key={c} className="py-4 pr-6 align-top text-base font-medium leading-[1.5] text-black/80">
                    <Spans spans={cell} locale={locale} />
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Each block's section heading, to name the tables in it for screen readers. */
function sectionNames(blocks: GuideBodyBlock[]): string[] {
  const names: string[] = [];
  let current = "";
  for (const b of blocks) {
    if (b.type === "h2") current = b.text;
    names.push(current);
  }
  return names;
}

export default function GuideBody({
  blocks,
  stays,
  locale = "en",
}: {
  blocks: GuideBodyBlock[];
  stays: Map<string, StayCardItem>;
  locale?: Locale;
}) {
  const sections = sectionNames(blocks);
  return blocks.map((b, i) => {
    if (b.type === "h2") {
      return (
        <h2 key={i} id={b.id} className="text-3xl md:text-5xl font-black uppercase tracking-tighter leading-[0.95] mt-20 mb-8 scroll-mt-32">
          {brandSafe(b.text)}
        </h2>
      );
    }
    if (b.type === "h3") {
      return (
        <h3 key={i} className="text-sm font-black uppercase tracking-[2px] mt-12 mb-6">
          {brandSafe(b.text)}
        </h3>
      );
    }
    if (b.type === "table") return <Table key={i} head={b.head} rows={b.rows} label={sections[i] || GUIDES_TEXT[locale].comparison} locale={locale} />;
    if (b.type === "ul") {
      const cards = stayLinksIn(b.items).flatMap((l) => (stays.has(l.slug) ? [stays.get(l.slug)!] : []));
      return (
        <Fragment key={i}>
          <ul className={`${TEXT} list-disc pl-6 flex flex-col gap-4 my-8 marker:text-black/40`}>
            {b.items.map((item, j) => (
              <li key={j}>
                <Spans spans={item} locale={locale} />
              </li>
            ))}
          </ul>
          {cards.length > 0 && (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-x-4 gap-y-8 my-10">
              {cards.map((stay) => (
                <StayMiniCard key={stay.slug} stay={stay} locale={locale} />
              ))}
            </div>
          )}
        </Fragment>
      );
    }
    return (
      <p key={i} className={`${TEXT} my-6`}>
        <Spans spans={b.spans} locale={locale} />
      </p>
    );
  });
}
