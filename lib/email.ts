// Outgoing email, through Resend's HTTP API (no SDK: one POST is all we need).
//
// Server code only: the key never leaves the server. Every caller gets a
// result back and nothing here throws, so a mail problem can never break the
// request that asked for the email.

if (typeof window !== "undefined") {
  throw new Error("lib/email.ts holds the Resend key and must only be used in server code.");
}

const RESEND_URL = "https://api.resend.com/emails";

/** Who every email comes from, unless RESEND_FROM says otherwise. */
export const DEFAULT_FROM = "HighTunis <hello@hightunis.com>";

export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  html?: string;
  replyTo?: string;
  /**
   * Resend sends a message once per key (for 24 hours), so a retry after a
   * timeout cannot send the same email twice.
   */
  idempotencyKey?: string;
};

export type EmailResult =
  | { status: "sent"; id: string | null }
  | { status: "failed"; reason: string }
  /** Not sent on purpose: no RESEND_API_KEY. */
  | { status: "skipped"; reason: string };

export type EmailClient = { send(message: EmailMessage): Promise<EmailResult> };

type ClientOptions = {
  apiKey: string;
  from: string;
  url?: string;
  fetch?: typeof fetch;
  /** Milliseconds per attempt. */
  timeoutMs?: number;
  /** Milliseconds before the one retry. */
  retryDelayMs?: number;
};

/** Anything shaped like an email address, so no address ends up in a log or the database. */
export function redactAddresses(text: string): string {
  return text.replace(/[^\s@<>"'(),;:]+@[^\s@<>"'(),;:]+/g, "[address]");
}

const short = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

/** Resend's own words for a refusal ("validation_error: ..."), without any address. */
async function refusal(res: Response): Promise<string> {
  let detail = "";
  try {
    const body = (await res.json()) as { name?: unknown; message?: unknown };
    detail = [body.name, body.message].filter((part) => typeof part === "string" && part).join(": ");
  } catch {
    // Not JSON: the status says enough.
  }
  return short(redactAddresses(`Resend answered ${res.status}${detail ? ` (${detail})` : ""}`), 300);
}

/**
 * A Resend client. Tries twice at most: a second time only when the first
 * attempt could not reach Resend, or Resend was busy (429) or failing (5xx).
 * A refusal (a bad address, an unverified domain) is not retried.
 */
export function createResendClient(options: ClientOptions): EmailClient {
  const doFetch = options.fetch ?? fetch;
  const url = options.url ?? RESEND_URL;
  const timeoutMs = options.timeoutMs ?? 8000;
  const retryDelayMs = options.retryDelayMs ?? 1000;

  return {
    async send(message) {
      const body = JSON.stringify({
        from: options.from,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        ...(message.html ? { html: message.html } : {}),
        ...(message.replyTo ? { reply_to: message.replyTo } : {}),
      });
      const headers: Record<string, string> = {
        Authorization: `Bearer ${options.apiKey}`,
        "Content-Type": "application/json",
        ...(message.idempotencyKey ? { "Idempotency-Key": message.idempotencyKey } : {}),
      };

      let reason = "send failed";
      for (let attempt = 1; attempt <= 2; attempt++) {
        if (attempt === 2) await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
        try {
          const res = await doFetch(url, { method: "POST", headers, body, signal: AbortSignal.timeout(timeoutMs) });
          if (res.ok) {
            let id: string | null = null;
            try {
              const data = (await res.json()) as { id?: unknown };
              if (typeof data.id === "string") id = short(data.id, 100);
            } catch {
              // Sent; Resend's answer just had no id we could read.
            }
            return { status: "sent", id };
          }
          reason = await refusal(res);
          if (res.status !== 429 && res.status < 500) break;
        } catch (err) {
          reason =
            err instanceof Error && err.name === "TimeoutError"
              ? `Resend did not answer within ${timeoutMs / 1000} s`
              : short(redactAddresses(err instanceof Error ? `${err.name}: ${err.message}` : "send failed"), 300);
        }
      }
      return { status: "failed", reason };
    },
  };
}

let warnedNoKey = false;

/**
 * The client the site uses, from the environment: RESEND_API_KEY, and
 * RESEND_FROM (default "HighTunis <hello@hightunis.com>"). Without a key
 * nothing is sent: each email comes back "skipped", and the log says so once.
 *
 * RESEND_API_URL points the client at a fake Resend server for local tests.
 * It is ignored on Vercel, so a deployment can only ever talk to Resend.
 */
export function emailClientFromEnv(env: Record<string, string | undefined> = process.env): EmailClient {
  const apiKey = env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    return {
      async send() {
        if (!warnedNoKey) {
          warnedNoKey = true;
          console.warn("[email] RESEND_API_KEY is not set: emails are skipped.");
        }
        return { status: "skipped", reason: "RESEND_API_KEY is not set" };
      },
    };
  }
  const testUrl = !env.VERCEL ? env.RESEND_API_URL?.trim() : undefined;
  return createResendClient({ apiKey, from: env.RESEND_FROM?.trim() || DEFAULT_FROM, ...(testUrl ? { url: testUrl } : {}) });
}

/** Sends one email with the environment's client. Never throws. */
export function sendEmail(message: EmailMessage): Promise<EmailResult> {
  return emailClientFromEnv().send(message);
}
