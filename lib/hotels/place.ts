// How a stay's place reads on cards, pages and in the admin: "Gammarth, Tunis".
// Pure, so the admin (a client page) and the server share it.

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/**
 * The town, then the wider place, without saying the same name twice:
 * "Hammamet" and "Hammamet" give "Hammamet", "Sidi Bou Said" in
 * "Tunis & Sidi Bou Said" gives the wider place alone.
 */
export function placeLine(city: string | null | undefined, place: string | null | undefined): string {
  const c = city?.trim() ?? "";
  const p = place?.trim() ?? "";
  if (!c) return p;
  if (!p) return c;
  const fc = fold(c);
  const fp = fold(p);
  if (fp === fc || ` ${fp} `.includes(` ${fc} `)) return p;
  if (` ${fc} `.includes(` ${fp} `)) return c;
  return `${c}, ${p}`;
}
