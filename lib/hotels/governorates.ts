// Tunisia's 24 governorates, for placing every stay in one of them. Nuitee
// gives coordinates and a free-text town ("Djerba Midun", "Mezraia"), never a
// governorate, so each stay takes the governorate of the nearest town listed
// here. Towns along the borders that matter (La Marsa and Gammarth in Tunis,
// Bouficha and Enfidha in Sousse, Toujane in Médenine...) are listed, so the
// nearest one is the right side. The admin can override any stay.
//
// Pure data and functions: used by the sync, the public pages and the admin.

type Town = readonly [name: string, lat: number, lng: number];

export type Governorate = { slug: string; name: string; towns: readonly Town[] };

/** North to south (by the governorate's capital), the order the site lists them in. */
export const GOVERNORATES: readonly Governorate[] = [
  { slug: "bizerte", name: "Bizerte", towns: [["Bizerte", 37.274, 9.873], ["Ras Jebel", 37.215, 10.12], ["Ghar El Melh", 37.17, 10.19], ["Menzel Bourguiba", 37.15, 9.79], ["Mateur", 37.04, 9.66], ["Sejnane", 37.06, 9.24], ["Cap Serrat", 37.23, 9.22]] },
  { slug: "ariana", name: "Ariana", towns: [["Ariana", 36.862, 10.195], ["Raoued", 36.97, 10.2], ["La Soukra", 36.877, 10.25], ["Kalaat el-Andalous", 37.06, 10.12], ["Ettadhamen", 36.84, 10.1]] },
  { slug: "manouba", name: "Manouba", towns: [["Manouba", 36.808, 10.097], ["Tebourba", 36.83, 9.84], ["Oued Ellil", 36.83, 10.04], ["El Battan", 36.8, 9.84]] },
  { slug: "tunis", name: "Tunis", towns: [["Tunis", 36.806, 10.181], ["La Marsa", 36.878, 10.324], ["Sidi Bou Said", 36.871, 10.341], ["Carthage", 36.853, 10.333], ["Gammarth", 36.919, 10.287], ["La Goulette", 36.818, 10.305], ["Le Kram", 36.833, 10.316]] },
  { slug: "ben-arous", name: "Ben Arous", towns: [["Ben Arous", 36.753, 10.229], ["Hammam Lif", 36.727, 10.343], ["Ezzahra", 36.744, 10.308], ["Radès", 36.768, 10.275], ["Mornag", 36.68, 10.29], ["Borj Cedria", 36.7, 10.4]] },
  { slug: "beja", name: "Béja", towns: [["Béja", 36.725, 9.181], ["Testour", 36.55, 9.44], ["Nefza", 36.97, 9.08], ["Medjez el Bab", 36.65, 9.61], ["Teboursouk", 36.46, 9.25], ["Dougga", 36.42, 9.22]] },
  { slug: "jendouba", name: "Jendouba", towns: [["Jendouba", 36.501, 8.78], ["Tabarka", 36.955, 8.758], ["Aïn Draham", 36.78, 8.69], ["Bou Salem", 36.61, 8.97], ["Ghardimaou", 36.45, 8.44]] },
  { slug: "nabeul", name: "Nabeul", towns: [["Nabeul", 36.451, 10.735], ["Hammamet", 36.4, 10.616], ["Yasmine Hammamet", 36.365, 10.545], ["Kélibia", 36.847, 11.093], ["Korba", 36.578, 10.858], ["El Haouaria", 37.05, 11.01], ["Soliman", 36.696, 10.49], ["Grombalia", 36.6, 10.5], ["Dar Chaabane", 36.47, 10.75], ["Menzel Temime", 36.78, 10.99]] },
  { slug: "zaghouan", name: "Zaghouan", towns: [["Zaghouan", 36.402, 10.142], ["El Fahs", 36.37, 9.9], ["Nadhour", 36.12, 10.09], ["Zriba", 36.33, 10.21]] },
  { slug: "le-kef", name: "Le Kef", towns: [["Le Kef", 36.182, 8.714], ["Tajerouine", 35.89, 8.55], ["Dahmani", 35.95, 8.83], ["Sakiet Sidi Youssef", 36.22, 8.36]] },
  { slug: "siliana", name: "Siliana", towns: [["Siliana", 36.085, 9.37], ["Makthar", 35.86, 9.2], ["Gaâfour", 36.32, 9.33], ["Bou Arada", 36.35, 9.62], ["Rouhia", 35.65, 9.05]] },
  { slug: "sousse", name: "Sousse", towns: [["Sousse", 35.825, 10.636], ["Port El Kantaoui", 35.892, 10.598], ["Hammam Sousse", 35.861, 10.596], ["Hergla", 36.03, 10.51], ["Enfidha", 36.13, 10.38], ["Bouficha", 36.3, 10.45], ["Msaken", 35.73, 10.58], ["Sidi Bou Ali", 35.96, 10.47], ["Akouda", 35.87, 10.56]] },
  { slug: "monastir", name: "Monastir", towns: [["Monastir", 35.777, 10.826], ["Skanes", 35.765, 10.76], ["Sahline", 35.75, 10.71], ["Ksar Hellal", 35.64, 10.89], ["Moknine", 35.63, 10.9], ["Bekalta", 35.62, 11.0], ["Jemmal", 35.62, 10.76], ["Teboulba", 35.64, 10.96], ["Ksibet el Mediouni", 35.68, 10.84]] },
  { slug: "kairouan", name: "Kairouan", towns: [["Kairouan", 35.678, 10.096], ["Haffouz", 35.63, 9.67], ["Sbikha", 35.93, 10.02], ["Bou Hajla", 35.32, 10.05], ["Nasrallah", 35.35, 9.82]] },
  { slug: "mahdia", name: "Mahdia", towns: [["Mahdia", 35.504, 11.062], ["Chebba", 35.237, 11.115], ["El Jem", 35.3, 10.71], ["Ksour Essef", 35.42, 10.99], ["Salakta", 35.39, 11.04]] },
  { slug: "kasserine", name: "Kasserine", towns: [["Kasserine", 35.168, 8.836], ["Sbeitla", 35.23, 9.13], ["Thala", 35.57, 8.67], ["Fériana", 34.95, 8.57]] },
  { slug: "sidi-bouzid", name: "Sidi Bouzid", towns: [["Sidi Bouzid", 35.038, 9.485], ["Regueb", 34.86, 9.79], ["Meknassy", 34.61, 9.61], ["Jilma", 35.27, 9.42], ["Mezzouna", 34.58, 9.84]] },
  { slug: "sfax", name: "Sfax", towns: [["Sfax", 34.74, 10.76], ["Kerkennah", 34.71, 11.19], ["Sidi Mansour", 34.8, 10.86], ["Mahrès", 34.53, 10.5], ["Jebiniana", 35.03, 10.91], ["El Hencha", 35.13, 10.74], ["Agareb", 34.74, 10.53], ["La Skhira", 34.3, 10.07]] },
  { slug: "gafsa", name: "Gafsa", towns: [["Gafsa", 34.425, 8.784], ["Metlaoui", 34.32, 8.4], ["Redeyef", 34.38, 8.15], ["El Guettar", 34.34, 8.95], ["Moularès", 34.49, 8.27]] },
  { slug: "tozeur", name: "Tozeur", towns: [["Tozeur", 33.92, 8.133], ["Nefta", 33.873, 7.877], ["Tamerza", 34.38, 7.94], ["Chebika", 34.32, 8.02], ["Degache", 33.98, 8.21], ["Midès", 34.4, 7.92]] },
  { slug: "gabes", name: "Gabès", towns: [["Gabès", 33.881, 10.098], ["Matmata", 33.544, 9.967], ["Mareth", 33.63, 10.29], ["El Hamma", 33.89, 9.8], ["Ghannouch", 33.93, 10.06], ["Métouia", 33.96, 10.0]] },
  { slug: "kebili", name: "Kébili", towns: [["Kébili", 33.705, 8.969], ["Douz", 33.457, 9.02], ["Ksar Ghilane", 32.99, 9.64], ["Souk Lahad", 33.79, 8.86], ["Zaafrane", 33.44, 8.93], ["Jemna", 33.58, 9.01]] },
  { slug: "medenine", name: "Médenine", towns: [["Médenine", 33.354, 10.505], ["Houmt Souk", 33.875, 10.857], ["Midoun", 33.808, 10.993], ["Aghir", 33.76, 11.02], ["Ajim", 33.72, 10.75], ["Guellala", 33.73, 10.86], ["Zarzis", 33.504, 11.112], ["Ben Gardane", 33.14, 11.22], ["Beni Khedache", 33.25, 10.19], ["Toujane", 33.47, 10.13], ["Djorf", 33.69, 10.73]] },
  { slug: "tataouine", name: "Tataouine", towns: [["Tataouine", 32.929, 10.451], ["Chenini", 32.91, 10.26], ["Douiret", 32.89, 10.29], ["Ksar Ouled Soltane", 32.78, 10.51], ["Ghomrassen", 33.06, 10.34], ["Remada", 32.31, 10.39]] },
];

const BY_SLUG = new Map(GOVERNORATES.map((g) => [g.slug, g]));

export function isGovernorate(slug: unknown): slug is string {
  return typeof slug === "string" && BY_SLUG.has(slug);
}

export function governorateName(slug: string | null | undefined): string {
  return (slug && BY_SLUG.get(slug)?.name) || "";
}

/** Distance in km on the Earth's surface. */
function km(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const r = Math.PI / 180;
  const a =
    Math.sin(((lat2 - lat1) * r) / 2) ** 2 +
    Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lng2 - lng1) * r) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(a));
}

/**
 * The governorate a point is in: that of the nearest listed town. Null for a
 * point more than 150 km from every town (bad coordinates, or not Tunisia).
 */
export function governorateOf(lat: number | null, lng: number | null): string | null {
  if (lat === null || lng === null || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  let best: { slug: string; d: number } | null = null;
  for (const g of GOVERNORATES) {
    for (const [, tlat, tlng] of g.towns) {
      const d = km(lat, lng, tlat, tlng);
      if (!best || d < best.d) best = { slug: g.slug, d };
    }
  }
  return best && best.d <= 150 ? best.slug : null;
}
