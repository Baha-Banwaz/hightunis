import { z } from "zod";
import { INQUIRY_STATUSES } from "./inquiry-status.ts";
import { TRANSPORT_ADD_ON_KINDS } from "./planner/types.ts";
import { GOVERNORATES } from "./hotels/governorates.ts";

// Every payload that reaches the database passes through one of these schemas.
// z.object() strips unknown keys, so a client cannot write a column it was
// never meant to touch (e.g. `status` on a public inquiry, or `id`).

/** Strips C0 control characters (tab and newline survive) and trims. */
const clean = (value: string) =>
  value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();

const text = (max: number) => z.string().transform(clean).pipe(z.string().max(max));

const requiredText = (max: number, label: string) =>
  z
    .string()
    .transform(clean)
    .pipe(z.string().min(1, `${label} is required`).max(max, `${label} is too long`));

/** "" and null both mean "no value" in the admin forms. */
const optionalText = (max: number) =>
  z
    .union([z.string(), z.null()])
    .transform((v) => (v === null ? null : clean(v) || null))
    .pipe(z.string().max(max).nullable());

/** Absolute http(s) URL or a root-relative path. Blocks javascript: and data:. */
const imageUrl = (max = 2048) =>
  z
    .union([z.string(), z.null()])
    .transform((v) => (v === null ? null : clean(v) || null))
    .pipe(
      z
        .string()
        .max(max)
        .refine((v) => /^https?:\/\//i.test(v) || /^\/[^/]/.test(v), {
          message: "Must be an http(s) URL or a root-relative path",
        })
        .nullable()
    );

// 8-15 digits, optional leading +, punctuation allowed. Mirrors the client regex.
const phone = z
  .string()
  .transform(clean)
  .pipe(
    z.string().refine((v) => {
      if (!/^\+?[\d\s().-]{8,20}$/.test(v)) return false;
      const digits = v.replace(/\D/g, "").length;
      return digits >= 8 && digits <= 15;
    }, "Enter a valid phone number")
  );

const isoDate = z.iso.date();

const slug = z
  .string()
  .transform((v) => clean(v).toLowerCase())
  .pipe(
    z
      .string()
      .min(1, "Slug is required")
      .max(120)
      .regex(
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
        "Slug may contain lowercase letters, numbers and hyphens only"
      )
  );

const email = z
  .string()
  .transform(clean)
  .pipe(z.email("Enter a valid email address").max(254));

// ---------------------------------------------------------------------------
// Public (unauthenticated) input
// ---------------------------------------------------------------------------

/** Bots fill hidden fields; humans leave them empty. */
const honeypot = z
  .string()
  .max(0, "Rejected")
  .optional();

export const contactInquirySchema = z.object({
  kind: z.literal("contact"),
  name: requiredText(120, "Name"),
  email,
  type: requiredText(120, "Subject"),
  message: requiredText(5000, "Message"),
  // Must be literally true. An unticked box is a validation failure with a
  // readable message, not a silently stored false.
  consent: z.literal(true, {
    error: "Please confirm you are happy for us to contact you about this enquiry",
  }),
  company: honeypot,
  /** The site the request came from: stored, and the consent is recorded in its words. */
  locale: z.enum(["en", "fr"]).default("en"),
});

export const bookingInquirySchema = z.object({
  kind: z.literal("booking"),
  name: requiredText(120, "Name"),
  email,
  phone,
  propertyId: z.uuid("Unknown property"),
  checkIn: isoDate,
  checkOut: isoDate,
  message: text(2000).optional(),
  // Must be literally true. An unticked box is a validation failure with a
  // readable message, not a silently stored false.
  consent: z.literal(true, {
    error: "Please confirm you are happy for us to contact you about this enquiry",
  }),
  company: honeypot,
  /** The site the request came from: stored, and the consent is recorded in its words. */
  locale: z.enum(["en", "fr"]).default("en"),
});

/**
 * "Request this plan" from the AI trip planner. The plan itself is not taken
 * from the client: the route loads the last plan the server priced for this
 * session.
 */
export const planEnquirySchema = z.object({
  sessionId: z.uuid("This plan has expired. Please plan again."),
  name: requiredText(120, "Name"),
  email,
  phone,
  notes: text(2000).optional(),
  // Transport add-ons toggled on the plan's day cards. Known kinds only.
  addOns: z
    .array(
      z.object({
        kind: z.enum(TRANSPORT_ADD_ON_KINDS),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use YYYY-MM-DD"),
      }),
    )
    .max(20)
    .optional(),
  // Refs of the plan's transfers the guest switched off on the day cards.
  // Matched against the stored plan on the server; unknown refs are ignored.
  removedTransfers: z.array(z.string().max(120)).max(20).optional(),
  // Refs of the plan's experiences the guest removed, matched the same way.
  removedExperiences: z.array(z.string().max(120)).max(30).optional(),
  consent: z.literal(true, {
    error: "Please confirm you are happy for us to contact you about this enquiry",
  }),
  company: honeypot,
  /** The site the request came from: stored, and the consent is recorded in its words. */
  locale: z.enum(["en", "fr"]).default("en"),
});

export type PlanEnquiry = z.infer<typeof planEnquirySchema>;

/** "Ask the concierge" on a Nuitee hotel's page. */
export const hotelInquirySchema = z.object({
  kind: z.literal("hotel"),
  name: requiredText(120, "Name"),
  email,
  phone,
  hotelId: z.uuid("Unknown hotel"),
  checkIn: isoDate,
  checkOut: isoDate,
  adults: z.number().int().min(1).max(8),
  childrenAges: z.array(z.number().int().min(0).max(17)).max(6).default([]),
  message: text(2000).optional(),
  consent: z.literal(true, {
    error: "Please confirm you are happy for us to contact you about this enquiry",
  }),
  company: honeypot,
  /** The site the request came from: stored, and the consent is recorded in its words. */
  locale: z.enum(["en", "fr"]).default("en"),
});

export const publicInquirySchema = z.discriminatedUnion("kind", [
  contactInquirySchema,
  bookingInquirySchema,
  hotelInquirySchema,
]);

export type PublicInquiry = z.infer<typeof publicInquirySchema>;

/**
 * Inquiry list filters. These arrive from the URL query string, so the UI's
 * filter state survives a refresh and is shareable.
 *
 * dateField picks what the range means: when the enquiry arrived, or when the
 * stay happens. They answer different questions and are never both applied.
 */
export const inquiryFilterSchema = z
  .object({
    /** One enquiry: the "Open in Admin" link in the team email. */
    id: z.uuid().optional(),
    status: z.enum(INQUIRY_STATUSES).optional(),
    propertyId: z.uuid().optional(),
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
    dateField: z.enum(["created", "stay"]).default("created"),
  })
  .refine((v) => !v.from || !v.to || v.to >= v.from, {
    message: "The end of the range must be on or after the start",
    path: ["to"],
  });

export type InquiryFilters = z.infer<typeof inquiryFilterSchema>;

export const availabilityQuerySchema = z.object({
  propertyId: z.uuid(),
});

// ---------------------------------------------------------------------------
// Admin input (authenticated, but still validated and column-scoped)
// ---------------------------------------------------------------------------

// Re-exported for the admin UI, which imports statuses and schemas together.
export { INQUIRY_STATUSES } from "./inquiry-status.ts";

/**
 * A coordinate, or null for "not placed on the map".
 *
 * null FIRST, for the same reason amount_cents orders its union that way:
 * z.coerce.number() turns null into 0, and 0 is a real coordinate in the
 * Gulf of Guinea. Taking the null branch first stops clearing a coordinate
 * from silently placing the property off the coast of Ghana.
 */
const coordinate = (min: number, max: number, label: string) =>
  z
    .union([z.null(), z.literal(""), z.coerce.number().min(min, `${label} must be between ${min} and ${max}`).max(max, `${label} must be between ${min} and ${max}`)])
    .transform((v) => (v === "" || v === null ? null : v));

/** The custom SEO texts' limits, as in supabase-phase12-seo.sql. */
export const SEO_TITLE_MAX = 120;
export const SEO_DESCRIPTION_MAX = 320;

const propertyBase = z.object({
  name: requiredText(200, "Name"),
  slug,
  category: requiredText(80, "Category"),
  location: requiredText(160, "Location"),
  latitude: coordinate(-90, 90, "Latitude").optional(),
  longitude: coordinate(-180, 180, "Longitude").optional(),
  price: requiredText(80, "Price"),
  description: requiredText(8000, "Description"),
  image_url: imageUrl().pipe(z.string({ error: "A main image is required" })),
  gallery: z.array(z.string().max(2048)).max(40).default([]),
  amenities: z
    .array(z.string().transform(clean).pipe(z.string().max(120)))
    .max(60)
    .default([]),
  featured: z.boolean().default(false),
  published: z.boolean().default(true),
  order: z.coerce.number().int().min(0).max(100000).default(0),
  // Empty: the page's title and description are generated (lib/hotels/seo.ts).
  seo_title: optionalText(SEO_TITLE_MAX).optional(),
  seo_description: optionalText(SEO_DESCRIPTION_MAX).optional(),
});

const serviceBase = z.object({
  title: requiredText(200, "Title"),
  description: requiredText(8000, "Description"),
  icon: optionalText(80).optional(),
  image_url: imageUrl().optional(),
  order: z.coerce.number().int().min(0).max(100000).default(0),
  published: z.boolean().default(true),
});

const blogPostBase = z.object({
  title: requiredText(250, "Title"),
  slug,
  content: requiredText(100000, "Content"),
  cover_image: imageUrl().optional(),
  excerpt: optionalText(500).optional(),
  published: z.boolean().default(false),
  published_at: z.union([z.iso.datetime({ offset: true }), z.null()]).default(null),
});

const teamBase = z.object({
  name: requiredText(120, "Name"),
  role: requiredText(120, "Role"),
  photo_url: imageUrl().optional(),
  bio: optionalText(2000).optional(),
  order: z.coerce.number().int().min(0).max(100000).default(0),
});

const testimonialBase = z.object({
  author: requiredText(120, "Author"),
  role: optionalText(120).optional(),
  quote: requiredText(2000, "Quote"),
  photo_url: imageUrl().optional(),
  published: z.boolean().default(true),
});

// The public form creates inquiries; the admin only ever edits them.
const inquiryBase = z.object({
  name: requiredText(120, "Name"),
  email,
  phone: z.union([phone, z.null(), z.literal("")]).transform((v) => v || null),
  type: requiredText(200, "Type"),
  message: text(8000),
  status: z.enum(INQUIRY_STATUSES),
  property_id: z.union([z.uuid(), z.null(), z.literal("")]).transform((v) => v || null),
  check_in: z.union([isoDate, z.null()]).default(null),
  check_out: z.union([isoDate, z.null()]).default(null),
  // Minor units. int4 caps at EUR 21,474,836 - ample for a stay.
  // null/"" FIRST: z.coerce.number() turns null into 0, and a union takes the
  // first branch that matches - so clearing an amount would have written a
  // real zero, which counts as revenue and hides the missing-amount flag.
  amount_cents: z
    .union([z.null(), z.literal(""), z.coerce.number().int().min(0).max(2147483647)])
    .transform((v) => (v === "" || v === null ? null : v))
    .optional(),
  currency: z
    .string()
    .transform(clean)
    .pipe(z.string().regex(/^[A-Z]{3}$/, "Currency must be a 3-letter code"))
    .optional(),
  // confirmed_at and cancelled_at are intentionally not here. The server sets
  // them from the transition; a client must never be able to backdate revenue.
});

const propertyBookingBase = z.object({
  property_id: z.uuid(),
  start_date: isoDate,
  end_date: isoDate,
  source: z.enum(["manual", "inquiry"]).default("manual"),
  inquiry_id: z.union([z.uuid(), z.null()]).default(null),
  note: optionalText(500).optional(),
  guest_name: optionalText(120).optional(),
  guest_email: z.union([email, z.null(), z.literal("")]).transform((v) => v || null).optional(),
  guest_phone: z.union([phone, z.null(), z.literal("")]).transform((v) => v || null).optional(),
});

const endAfterStart = <T extends { start_date: string; end_date: string }>(v: T) =>
  v.end_date > v.start_date;

/**
 * Table name -> { create, update }.
 * `update` is partial: the admin UI sends single-field payloads for its
 * publish/feature toggles and for inline status changes.
 */
export const ADMIN_SCHEMAS: Record<
  string,
  { create: z.ZodType; update: z.ZodType }
> = {
  properties: { create: propertyBase, update: propertyBase.partial() },
  services: { create: serviceBase, update: serviceBase.partial() },
  blog_posts: { create: blogPostBase, update: blogPostBase.partial() },
  team: { create: teamBase, update: teamBase.partial() },
  testimonials: { create: testimonialBase, update: testimonialBase.partial() },
  inquiries: { create: inquiryBase, update: inquiryBase.partial() },
  property_bookings: {
    create: propertyBookingBase.refine(endAfterStart, {
      message: "End date must be after the start date",
      path: ["end_date"],
    }),
    update: propertyBookingBase.partial(),
  },
};

/** Turns a ZodError into one readable sentence for the UI. */
export function formatZodError(error: z.ZodError): string {
  return error.issues
    .map((i) => (i.path.length ? `${i.path.join(".")}: ${i.message}` : i.message))
    .join("; ");
}

export type ParseResult =
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; error: string };

/**
 * Validates an admin payload for one collection.
 *
 * The update path exists because of a real data-loss bug. `.partial()` makes
 * each field optional but does NOT remove `.default()`, so an absent key still
 * resolves to its default: `{status:"booked"}` parsed to
 * `{status:"booked", check_in:null, check_out:null}`. Supabase writes every key
 * it is given, so those defaults overwrote real columns - a Featured toggle on
 * a property was writing gallery=[] and amenities=[] as well.
 *
 * So an update result is intersected with the keys the client actually sent.
 * Absent means untouched, whatever the schema defaults say. This holds for any
 * collection and survives someone adding a `.default()` later.
 */
export function parseAdminPayload(
  collection: string,
  mode: "create" | "update",
  body: unknown
): ParseResult {
  const schema = ADMIN_SCHEMAS[collection]?.[mode];
  if (!schema) return { ok: false, error: "Invalid collection" };

  const parsed = schema.safeParse(body);
  if (!parsed.success) return { ok: false, error: formatZodError(parsed.error) };

  const data = { ...(parsed.data as Record<string, unknown>) };

  if (mode === "update") {
    // safeParse above only succeeds for a plain object, so this is safe.
    const sent = new Set(Object.keys(body as Record<string, unknown>));
    for (const key of Object.keys(data)) {
      if (!sent.has(key)) delete data[key];
    }
    if (Object.keys(data).length === 0) {
      return { ok: false, error: "Nothing to update" };
    }
  }

  return { ok: true, data };
}

// ---------------------------------------------------------------------------
// Admin: the Hotels page
// ---------------------------------------------------------------------------

// "The HighTunis guide" on a stay (supabase-phase13-stay-guides.sql has the same limits).
export const GUIDE_BEST_FOR_MAX = 400;
export const GUIDE_BODY_MAX = 20000;
export const GUIDE_LIST_MAX = 30;
export const GUIDE_ITEM_MAX = 600;
export const GUIDE_QUESTION_MAX = 300;
export const GUIDE_ANSWER_MAX = 3000;

/** Multi-line text, Windows line ends made plain; empty: null. */
const optionalLongText = (max: number) =>
  z
    .union([z.string(), z.null()])
    .transform((v) => (v === null ? null : clean(v.replace(/\r\n?/g, "\n")) || null))
    .pipe(z.string().max(max).nullable());

/** The guide's fields as the admin saves them: empty items dropped, an empty list null. */
const adminGuideSchema = z
  .object({
    id: z.uuid(),
    guide_best_for: optionalText(GUIDE_BEST_FOR_MAX),
    guide_body: optionalLongText(GUIDE_BODY_MAX),
    guide_good_to_know: z
      .array(z.string().transform(clean).pipe(z.string().max(GUIDE_ITEM_MAX)))
      .max(GUIDE_LIST_MAX)
      .transform((items) => items.filter(Boolean))
      .transform((items) => (items.length ? items : null)),
    guide_faqs: z
      .array(
        z
          .object({
            q: z.string().transform(clean).pipe(z.string().max(GUIDE_QUESTION_MAX)),
            a: z.string().transform(clean).pipe(z.string().max(GUIDE_ANSWER_MAX)),
          })
          .strict(),
      )
      .max(GUIDE_LIST_MAX)
      .transform((faqs) => faqs.filter((f) => f.q || f.a))
      .refine((faqs) => faqs.every((f) => f.q && f.a), "Every question needs an answer, and every answer a question.")
      .transform((faqs) => (faqs.length ? faqs : null)),
  })
  .strict();

/**
 * One toggle on a stay, its governorate set by hand (null: back to the
 * sync's), its own SEO title and description (empty: generated), its guide,
 * or the featured stays' new order (ids, first first).
 */
export const adminHotelPatchSchema = z.union([
  z.object({ id: z.uuid(), featured: z.boolean() }).strict(),
  z.object({ id: z.uuid(), hidden: z.boolean() }).strict(),
  z.object({ id: z.uuid(), governorate: z.enum(GOVERNORATES.map((g) => g.slug) as [string, ...string[]]).nullable() }).strict(),
  z
    .object({ id: z.uuid(), seo_title: optionalText(SEO_TITLE_MAX), seo_description: optionalText(SEO_DESCRIPTION_MAX) })
    .strict(),
  adminGuideSchema,
  z.object({ order: z.array(z.uuid()).min(1).max(100) }).strict(),
]);

// ---------------------------------------------------------------------------
// Admin: the Guides page (/guides; supabase-phase14-guides.sql has the same limits)
// ---------------------------------------------------------------------------

export const REGION_GUIDE_TITLE_MAX = 200;
export const REGION_GUIDE_META_MAX = 320;
export const REGION_GUIDE_BODY_MAX = 60000;

/** Multi-line text, Windows line ends made plain, required. */
const longText = (max: number, label: string) =>
  z
    .string()
    .transform((v) => clean(v.replace(/\r\n?/g, "\n")))
    .pipe(z.string().min(1, `${label} is required`).max(max, `${label} is too long`));

/**
 * One guide as the admin saves it, found by its slug (which is its address
 * and is not changed here). Every field is sent: an empty one is an error,
 * not a deletion. FAQs: empty pairs dropped, half-filled ones refused.
 */
export const adminRegionGuideSchema = z
  .object({
    slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(100),
    title: requiredText(REGION_GUIDE_TITLE_MAX, "Page title"),
    heading: requiredText(REGION_GUIDE_TITLE_MAX, "Heading"),
    meta_description: requiredText(REGION_GUIDE_META_MAX, "Meta description"),
    body: longText(REGION_GUIDE_BODY_MAX, "The guide's text"),
    faqs: z
      .array(
        z
          .object({
            q: z.string().transform(clean).pipe(z.string().max(GUIDE_QUESTION_MAX, "A question is too long")),
            a: z.string().transform(clean).pipe(z.string().max(GUIDE_ANSWER_MAX, "An answer is too long")),
          })
          .strict(),
      )
      .max(GUIDE_LIST_MAX)
      .transform((faqs) => faqs.filter((f) => f.q || f.a))
      .refine((faqs) => faqs.every((f) => f.q && f.a), "Every question needs an answer, and every answer a question."),
  })
  .strict();

// ---------------------------------------------------------------------------
// Admin: the French text of a stay, guide, estate or service, saved by hand
// (supabase-phase15-french.sql has the same limits). Saved as "reviewed": the
// translation job never overwrites it. Empty fields: null, and the French
// page shows the English (or the French template, for SEO texts) there.
// ---------------------------------------------------------------------------

export const FRENCH_PARAGRAPHS_MAX = 60;
export const FRENCH_PARAGRAPH_MAX = 5000;
export const FRENCH_FACILITIES_MAX = 300;
export const FRENCH_FACILITY_MAX = 120;

/** Lines or paragraphs: empty ones dropped, an empty list null. */
const optionalTextList = (maxItems: number, maxItem: number) =>
  z
    .array(z.string().transform((v) => clean(v.replace(/\r\n?/g, "\n"))).pipe(z.string().max(maxItem)))
    .max(maxItems)
    .transform((items) => items.filter(Boolean))
    .transform((items) => (items.length ? items : null));

/** Questions and answers: empty pairs dropped, half-filled ones refused, none null. */
const optionalFaqs = z
  .array(
    z
      .object({
        q: z.string().transform(clean).pipe(z.string().max(GUIDE_QUESTION_MAX, "A question is too long")),
        a: z.string().transform(clean).pipe(z.string().max(GUIDE_ANSWER_MAX, "An answer is too long")),
      })
      .strict(),
  )
  .max(GUIDE_LIST_MAX)
  .transform((faqs) => faqs.filter((f) => f.q || f.a))
  .refine((faqs) => faqs.every((f) => f.q && f.a), "Every question needs an answer, and every answer a question.")
  .transform((faqs) => (faqs.length ? faqs : null));

const guideSlug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(100);

// Each field is optional: the editor sends the fields it shows (a stay
// without a guide has no guide fields), and only those are written.
const frenchHotel = z
  .object({
    description_fr: optionalTextList(FRENCH_PARAGRAPHS_MAX, FRENCH_PARAGRAPH_MAX).optional(),
    facilities_fr: optionalTextList(FRENCH_FACILITIES_MAX, FRENCH_FACILITY_MAX).optional(),
    seo_title_fr: optionalText(SEO_TITLE_MAX).optional(),
    seo_description_fr: optionalText(SEO_DESCRIPTION_MAX).optional(),
    guide_best_for_fr: optionalText(GUIDE_BEST_FOR_MAX).optional(),
    guide_body_fr: optionalLongText(GUIDE_BODY_MAX).optional(),
    guide_good_to_know_fr: optionalTextList(GUIDE_LIST_MAX, GUIDE_ITEM_MAX).optional(),
    guide_faqs_fr: optionalFaqs.optional(),
  })
  .strict();

const frenchGuide = z
  .object({
    title_fr: optionalText(REGION_GUIDE_TITLE_MAX).optional(),
    heading_fr: optionalText(REGION_GUIDE_TITLE_MAX).optional(),
    meta_description_fr: optionalText(REGION_GUIDE_META_MAX).optional(),
    body_fr: optionalLongText(REGION_GUIDE_BODY_MAX).optional(),
    faqs_fr: optionalFaqs.optional(),
  })
  .strict();

const frenchEstate = z
  .object({
    description_fr: optionalLongText(20000).optional(),
    seo_title_fr: optionalText(SEO_TITLE_MAX).optional(),
    seo_description_fr: optionalText(SEO_DESCRIPTION_MAX).optional(),
  })
  .strict();

const frenchService = z
  .object({
    title_fr: optionalText(200).optional(),
    description_fr: optionalLongText(5000).optional(),
  })
  .strict();

const frenchRequest = <K extends z.ZodType, F extends z.ZodType>(entity: "hotel" | "guide" | "estate" | "service", key: K, french: F) =>
  z.object({ entity: z.literal(entity), key, french: french.optional(), retranslate: z.literal(true).optional() }).strict();

/**
 * Save a row's French text as reviewed (`french`: the fields to write), or
 * ask for it to be translated again (`retranslate`: the next run replaces
 * it). A stay, estate or service is named by its id, a guide by its slug.
 */
export const adminFrenchSchema = z
  .discriminatedUnion("entity", [
    frenchRequest("hotel", z.uuid(), frenchHotel),
    frenchRequest("guide", guideSlug, frenchGuide),
    frenchRequest("estate", z.uuid(), frenchEstate),
    frenchRequest("service", z.uuid(), frenchService),
  ])
  .refine((v) => !v.french !== !v.retranslate, "Send the French text, or ask for a new translation, not both.");

export type AdminFrenchInput = z.infer<typeof adminFrenchSchema>;

/** Which row the French editor opens: GET ?entity=&key=. */
export const adminFrenchQuerySchema = z.union([
  z.object({ entity: z.enum(["hotel", "estate", "service"]), key: z.uuid() }),
  z.object({ entity: z.literal("guide"), key: guideSlug }),
]);
