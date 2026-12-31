/** Lettering of the map itself, and the frames the camera and the lens use. */

/** Extent of the relief image: public/harita/*.webp. */
export const RELIEF_BOUNDS: [[number, number], [number, number]] = [[0.5, 5], [48.5, 90]];

/** Israel, Gaza, the West Bank, Lebanon, Damascus and Amman: a thumb's width on the regional view. */
export const LEVANT: [[number, number], [number, number]] = [[29.9, 33.6], [34.8, 37.4]];

/** The lens has its own, sharper relief image. */
export const LENS_IMAGE: [[number, number], [number, number]] = [[28, 31.5], [36.5, 40]];

export const inLevant = (lat: number, lng: number): boolean => lat >= LEVANT[0][0] && lat <= LEVANT[1][0] && lng >= LEVANT[0][1] && lng <= LEVANT[1][1];

/** Name, longitude, latitude: where the lettering sits, not the centroid. */
export const COUNTRIES: Array<[string, number, number]> = [
  ['Türkiye', 33.6, 39.1], ['Suriye', 38.9, 35.1], ['Irak', 42.6, 32.6], ['İran', 55.4, 33.2], ['Suudi Arabistan', 44.6, 23.4],
  ['Mısır', 29.4, 26.8], ['Sudan', 31, 17.6], ['Yemen', 48.3, 16.2], ['Umman', 56.6, 20.8], ['Birleşik Arap Emirlikleri', 54.1, 23.2],
  ['Ürdün', 37.2, 30.7], ['Türkmenistan', 58.6, 39.4], ['Afganistan', 65.2, 33.6], ['Pakistan', 65.4, 28.2], ['Eritre', 38.7, 15.4],
  ['Etiyopya', 39.4, 11.4], ['Libya', 21.4, 27.4], ['Azerbaycan', 47.7, 40.4], ['Kuveyt', 47.3, 29.3], ['İsrail', 34.85, 30.55],
  ['Lübnan', 36.02, 34.05], ['Katar', 51.2, 25.3], ['Bahreyn', 50.55, 26.05], ['Kıbrıs', 33.1, 35.05], ['Yunanistan', 22, 39.4],
  ['Hindistan', 76, 23], ['Somali', 46, 6], ['Özbekistan', 63, 42.2], ['Gürcistan', 43.4, 42.2], ['Çad', 18.6, 15.5]
];

export const SEAS: Array<[string, number, number]> = [
  ['Akdeniz', 28.6, 34], ['Kızıldeniz', 37.7, 21.4], ['Basra Körfezi', 50.6, 27.6], ['Umman Denizi', 61.4, 22.8],
  ['Hazar Denizi', 51.2, 40.3], ['Aden Körfezi', 48, 12.4], ['Karadeniz', 34.5, 43.2]
];

/** Third number: 1 shows from the regional view, 3 only close up. */
export const CITIES: Array<[string, number, number, 1 | 2 | 3]> = [
  ['Ankara', 32.86, 39.93, 2], ['Kahire', 31.24, 30.04, 1], ['Şam', 36.29, 33.51, 1], ['Beyrut', 35.5, 33.89, 2], ['Bağdat', 44.37, 33.32, 1],
  ['Basra', 47.78, 30.51, 2], ['Musul', 43.13, 36.34, 2], ['Erbil', 44.01, 36.19, 3], ['Tebriz', 46.29, 38.08, 2], ['İsfahan', 51.67, 32.65, 2],
  ['Şiraz', 52.53, 29.61, 2], ['Meşhed', 59.6, 36.3, 2], ['Tahran', 51.39, 35.69, 1], ['Bender Abbas', 56.27, 27.19, 3], ['Dubai', 55.27, 25.2, 1],
  ['Maskat', 58.4, 23.59, 2], ['Aden', 45.03, 12.79, 2], ['Cidde', 39.19, 21.49, 2], ['Mekke', 39.83, 21.39, 3], ['Riyad', 46.72, 24.69, 1],
  ['Doha', 51.53, 25.29, 2], ['Amman', 35.93, 31.95, 2], ['Kudüs', 35.21, 31.77, 2], ['Tel Aviv', 34.78, 32.09, 3], ['Halep', 37.16, 36.2, 2],
  ['Humus', 36.72, 34.73, 3], ['Deyrizor', 40.14, 35.34, 3], ['Marib', 45.32, 15.46, 3], ['Port Sudan', 37.22, 19.62, 3], ['Ahvaz', 48.67, 31.32, 3],
  ['Zahidan', 60.86, 29.5, 3], ['Kuveyt', 47.98, 29.38, 2], ['Sana', 44.19, 15.37, 2], ['Hudeyde', 42.95, 14.8, 3], ['Hayfa', 34.99, 32.79, 3]
];

/** Turkish country name → its outline in cizim.json. */
export const OUTLINE: Record<string, string> = {
  İsrail: 'israel', İran: 'iran', Lübnan: 'lebanon', Suriye: 'syria', Ürdün: 'jordan', Irak: 'iraq', Yemen: 'yemen', 'Suudi Arabistan': 'saudi', Katar: 'qatar',
  Bahreyn: 'bahrain', Kuveyt: 'kuwait', 'Birleşik Arap Emirlikleri': 'uae', Umman: 'oman', Türkiye: 'turkey', Mısır: 'egypt', Kıbrıs: 'cyprus', Pakistan: 'pakistan'
};

/** Too long to letter across the Emirates at any zoom people use. */
export const SHORT_NAME: Record<string, string> = { 'Birleşik Arap Emirlikleri': 'BAE' };
