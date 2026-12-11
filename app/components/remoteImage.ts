// Hotel photos from Nuitee are served by Cupid's CDN (static.cupid.travel),
// already sized and compressed. They are shown with next/image's
// `unoptimized`, so our server never proxies or re-encodes third-party
// images; the CSP's img-src allows *.cupid.travel.
export function isNuiteePhoto(src: string): boolean {
  return /^https:\/\/([a-z0-9-]+\.)*cupid\.travel\//i.test(src);
}
