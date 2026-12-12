# Fonts

`DMSans-variable.woff2` is DM Sans 4.004 (SIL Open Font License, from
github.com/google/fonts, `ofl/dmsans`), self-hosted so a build never has to
download it.

It matches what Google Fonts serves for DM Sans: the weight axis (100 to 1000)
kept variable, optical size fixed at 14, and the Latin and Latin Extended
characters of Google's two subset files merged into one file. Built with
fontTools: `instancer` with `opsz=14`, then `subset` to those code points,
all layout features, woff2.

`ArchivoBlack-latin.woff2` is Archivo Black 1.006 (SIL Open Font License),
the Latin file Google Fonts serves, unchanged. It is the wordmark face
(`app/fonts.ts`), which only ever used the Latin subset.
