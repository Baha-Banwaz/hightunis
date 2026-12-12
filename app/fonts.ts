import localFont from "next/font/local";

/**
 * The HIGHTUNIS wordmark face, used by the homepage hero and the footer.
 *
 * Both used to ask for 'Arial Black', Impact. That only works where the
 * visitor's device happens to have one of those installed: Mac and Windows
 * do, Android and Linux do not, so there the wordmark fell back to a thin
 * default sans and looked like a different brand. Archivo Black is the
 * closest freely licensed match to Arial Black, and the file is in
 * app/font-files, so every device draws the same letters and no build has to
 * download it.
 *
 * It has a single weight. Do not pair it with font-bold or font-black: the
 * browser would fake a heavier weight by smearing the outlines.
 */
export const wordmarkFont = localFont({
  src: "./font-files/ArchivoBlack-latin.woff2",
  weight: "400",
  style: "normal",
  display: "swap",
});
