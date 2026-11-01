import type { Theatre } from './types';

/** 0 = country, 1 = region/province/sea, 2 = city or town. */
export type Precision = 0 | 1 | 2;

export interface Place {
  name: string;
  lat: number;
  lng: number;
  precision: Precision;
  theatre: Theatre;
}

// "Name|Alias|Alias, lat, lng, precision" per line, grouped by theatre.
const GAZETTEER: Record<Exclude<Theatre, 'other'>, string> = {
  mideast: `
Israel, 31.5, 34.9, 0
Jerusalem, 31.778, 35.235, 2
Tel Aviv, 32.085, 34.781, 2
Haifa, 32.794, 34.989, 2
Ashkelon, 31.669, 34.571, 2
Ashdod, 31.804, 34.655, 2
Sderot, 31.525, 34.596, 2
Beersheba|Be'er Sheva|Beer Sheva, 31.252, 34.791, 2
Eilat, 29.558, 34.952, 2
Kiryat Shmona, 33.207, 35.57, 2
Metula, 33.279, 35.579, 2
Nahariya, 33.006, 35.098, 2
Safed|Tzfat, 32.965, 35.496, 2
Tiberias, 32.795, 35.531, 2
Netanya, 32.332, 34.857, 2
Herzliya, 32.166, 34.843, 2
Rishon LeZion|Rishon Lezion, 31.964, 34.804, 2
Petah Tikva|Petah Tiqva, 32.087, 34.887, 2
Ramat Gan, 32.068, 34.824, 2
Bnei Brak, 32.081, 34.833, 2
Holon, 32.011, 34.774, 2
Dimona, 31.069, 35.033, 2
Nevatim, 31.208, 35.012, 2
Ben Gurion Airport, 32.005, 34.887, 2
Golan Heights|Golan, 33.0, 35.75, 1
Galilee, 32.9, 35.4, 1
Negev, 30.8, 34.8, 1
Gaza Strip|Gaza, 31.42, 34.38, 1
Gaza City, 31.502, 34.467, 2
Khan Younis|Khan Yunis, 31.346, 34.306, 2
Rafah, 31.297, 34.245, 2
Deir al-Balah|Deir el-Balah, 31.418, 34.351, 2
Jabalia|Jabaliya, 31.532, 34.483, 2
Beit Lahia, 31.546, 34.495, 2
Beit Hanoun, 31.539, 34.536, 2
Nuseirat, 31.45, 34.39, 2
West Bank|Judea and Samaria, 31.95, 35.25, 1
Jenin, 32.461, 35.3, 2
Nablus, 32.222, 35.262, 2
Tulkarm, 32.31, 35.03, 2
Ramallah, 31.903, 35.204, 2
Hebron, 31.532, 35.099, 2
Bethlehem, 31.705, 35.202, 2
Jericho, 31.857, 35.444, 2
Qalqilya, 32.19, 34.97, 2
Tubas, 32.32, 35.37, 2
Lebanon, 33.85, 35.86, 0
Southern Lebanon|South Lebanon, 33.27, 35.4, 1
Beirut, 33.894, 35.502, 2
Dahieh|Dahiyeh|Dahiya, 33.85, 35.51, 2
Tyre, 33.271, 35.196, 2
Sidon, 33.563, 35.371, 2
Nabatieh, 33.378, 35.484, 2
Baalbek, 34.006, 36.218, 2
Bint Jbeil, 33.12, 35.43, 2
Bekaa, 33.85, 35.9, 1
Syria, 35.0, 38.5, 0
Damascus, 33.513, 36.292, 2
Aleppo, 36.202, 37.134, 2
Homs, 34.733, 36.713, 2
Hama, 35.131, 36.757, 2
Idlib, 35.931, 36.633, 2
Latakia, 35.523, 35.791, 2
Tartus, 34.889, 35.887, 2
Deir ez-Zor|Deir ezzor|Deir al-Zor|Deir Ezzor, 35.336, 40.141, 2
Raqqa, 35.952, 39.009, 2
Daraa|Deraa, 32.625, 36.106, 2
Quneitra, 33.126, 35.824, 2
Suwayda|Sweida, 32.709, 36.566, 2
Palmyra, 34.551, 38.269, 2
Qamishli, 37.052, 41.227, 2
Kobani, 36.891, 38.354, 2
Manbij, 36.528, 37.955, 2
Hasakah|Al-Hasakah, 36.507, 40.742, 2
Abu Kamal|Al-Bukamal|Albukamal, 34.452, 40.918, 2
Iraq, 33.2, 43.7, 0
Baghdad, 33.315, 44.366, 2
Erbil, 36.191, 44.009, 2
Mosul, 36.34, 43.13, 2
Basra, 30.508, 47.783, 2
Kirkuk, 35.468, 44.392, 2
Ain al-Asad, 33.8, 42.44, 2
Fallujah, 33.35, 43.78, 2
Ramadi, 33.42, 43.3, 2
Sulaymaniyah, 35.56, 45.43, 2
Iran, 32.4, 53.7, 0
Tehran, 35.689, 51.389, 2
Isfahan, 32.655, 51.668, 2
Natanz, 33.72, 51.92, 2
Fordow, 34.88, 50.99, 2
Shiraz, 29.59, 52.58, 2
Tabriz, 38.08, 46.29, 2
Bandar Abbas, 27.18, 56.27, 2
Kermanshah, 34.31, 47.07, 2
Mashhad, 36.3, 59.6, 2
Ahvaz, 31.32, 48.67, 2
Bushehr, 28.92, 50.83, 2
Qom, 34.64, 50.88, 2
Arak, 34.09, 49.69, 2
Kharg Island, 29.25, 50.32, 2
Strait of Hormuz|Hormuz, 26.57, 56.25, 1
Jordan, 31.24, 36.51, 0
Amman, 31.95, 35.93, 2
Sinai, 29.5, 33.8, 1
Cairo, 30.044, 31.236, 2
Doha, 25.29, 51.53, 2
Qatar, 25.35, 51.18, 0
Riyadh, 24.71, 46.68, 2
Saudi Arabia, 23.9, 45.1, 0
Abu Dhabi, 24.45, 54.38, 2
Dubai, 25.2, 55.27, 2
Ankara, 39.93, 32.86, 2
Istanbul, 41.01, 28.98, 2
Cyprus, 35.13, 33.43, 0
`,
  ukraine: `
Ukraine, 49.0, 31.4, 0
Kyiv|Kiev, 50.45, 30.523, 2
Kharkiv|Kharkov, 49.994, 36.23, 2
Odesa|Odessa, 46.482, 30.723, 2
Dnipro|Dnipropetrovsk, 48.464, 35.046, 2
Zaporizhzhia|Zaporizhia|Zaporozhye, 47.838, 35.139, 2
Kherson, 46.635, 32.617, 2
Mykolaiv|Nikolaev, 46.975, 31.995, 2
Sumy, 50.907, 34.798, 2
Chernihiv, 51.498, 31.289, 2
Poltava, 49.588, 34.551, 2
Lviv, 49.84, 24.03, 2
Ternopil, 49.553, 25.595, 2
Rivne, 50.62, 26.25, 2
Lutsk, 50.747, 25.325, 2
Khmelnytskyi, 49.42, 26.99, 2
Vinnytsia, 49.233, 28.468, 2
Zhytomyr, 50.254, 28.658, 2
Kropyvnytskyi, 48.51, 32.26, 2
Cherkasy, 49.444, 32.06, 2
Kremenchuk, 49.07, 33.42, 2
Kryvyi Rih, 47.91, 33.39, 2
Nikopol, 47.57, 34.4, 2
Marhanets, 47.64, 34.63, 2
Pavlohrad, 48.53, 35.87, 2
Izium, 49.21, 37.26, 2
Kupiansk, 49.71, 37.61, 2
Kramatorsk, 48.723, 37.556, 2
Sloviansk, 48.853, 37.605, 2
Kostiantynivka, 48.53, 37.71, 2
Druzhkivka, 48.63, 37.55, 2
Pokrovsk, 48.282, 37.181, 2
Myrnohrad, 48.3, 37.27, 2
Toretsk, 48.39, 37.85, 2
Chasiv Yar, 48.59, 37.84, 2
Bakhmut, 48.595, 38.0, 2
Avdiivka, 48.14, 37.75, 2
Vuhledar, 47.78, 37.25, 2
Siversk, 48.87, 38.1, 2
Lyman, 48.99, 37.8, 2
Kurakhove, 47.98, 37.28, 2
Huliaipole, 47.66, 36.26, 2
Orikhiv, 47.57, 35.79, 2
Velyka Novosilka, 47.84, 36.83, 2
Donetsk, 48.016, 37.803, 2
Luhansk, 48.574, 39.307, 2
Horlivka, 48.33, 38.06, 2
Makiivka, 48.05, 37.96, 2
Mariupol, 47.097, 37.543, 2
Melitopol, 46.85, 35.37, 2
Berdiansk, 46.76, 36.79, 2
Enerhodar, 47.5, 34.66, 2
Nova Kakhovka, 46.75, 33.37, 2
Donbas|Donbass, 48.3, 38.0, 1
Crimea, 45.3, 34.4, 1
Sevastopol, 44.616, 33.525, 2
Simferopol, 44.95, 34.1, 2
Kerch|Crimean Bridge, 45.3, 36.51, 2
Feodosia, 45.03, 35.38, 2
Dzhankoi, 45.71, 34.39, 2
Russia, 54.5, 39.5, 0
Moscow, 55.756, 37.617, 2
Belgorod, 50.595, 36.587, 2
Kursk, 51.73, 36.193, 2
Sudzha, 51.19, 35.27, 2
Bryansk, 53.243, 34.364, 2
Voronezh, 51.672, 39.184, 2
Rostov-on-Don|Rostov, 47.236, 39.713, 2
Taganrog, 47.21, 38.94, 2
Krasnodar, 45.035, 38.975, 2
Novorossiysk, 44.72, 37.77, 2
Tuapse, 44.1, 39.08, 2
Sochi, 43.6, 39.73, 2
Saratov, 51.53, 46.03, 2
Engels, 51.48, 46.12, 2
Kazan, 55.79, 49.12, 2
Yelabuga|Alabuga, 55.76, 52.05, 2
St. Petersburg|St Petersburg|Saint Petersburg, 59.94, 30.31, 2
Smolensk, 54.78, 32.05, 2
Oryol|Orel, 52.97, 36.07, 2
Lipetsk, 52.61, 39.6, 2
Tula, 54.19, 37.62, 2
Kaluga, 54.51, 36.26, 2
Tver, 56.86, 35.9, 2
Yaroslavl, 57.63, 39.87, 2
Ryazan, 54.63, 39.74, 2
Volgograd, 48.71, 44.51, 2
Murmansk, 68.97, 33.08, 2
Kaliningrad, 54.71, 20.51, 2
Black Sea, 43.4, 34.0, 1
Belarus, 53.7, 27.95, 0
Minsk, 53.9, 27.56, 2
Moldova, 47.4, 28.4, 0
Transnistria, 47.2, 29.4, 1
Chisinau, 47.01, 28.86, 2
Poland, 51.92, 19.15, 0
Rzeszow|Rzeszów, 50.04, 22.0, 2
`,
  redsea: `
Yemen, 15.6, 48.0, 0
Sanaa|Sana'a, 15.369, 44.191, 2
Aden, 12.785, 45.019, 2
Hodeidah|Hudaydah|Al Hudaydah, 14.798, 42.954, 2
Saada|Sa'ada, 16.94, 43.76, 2
Marib, 15.46, 45.32, 2
Taiz, 13.58, 44.02, 2
Mukalla, 14.54, 49.13, 2
Ras Isa|Ras Issa, 15.2, 42.7, 2
Bab el-Mandeb|Bab al-Mandab|Bab-el-Mandeb, 12.58, 43.33, 1
Red Sea, 20.0, 38.5, 1
Gulf of Aden, 12.5, 47.5, 1
Djibouti, 11.59, 43.15, 2
`,
  sudan: `
Sudan, 15.5, 30.2, 0
Khartoum, 15.501, 32.56, 2
Omdurman, 15.64, 32.48, 2
Bahri|Khartoum North, 15.64, 32.55, 2
El Fasher|El-Fasher|Al-Fashir|Al Fashir, 13.63, 25.35, 2
Nyala, 12.05, 24.88, 2
El Obeid|El-Obeid, 13.18, 30.22, 2
Port Sudan, 19.616, 37.216, 2
Kassala, 15.45, 36.4, 2
Wad Madani, 14.4, 33.52, 2
Gezira|Al Jazirah, 14.5, 33.2, 1
Darfur, 13.5, 24.5, 1
Kordofan, 12.5, 29.5, 1
Kadugli, 11.01, 29.72, 2
Dilling, 12.05, 29.65, 2
El Geneina|Geneina, 13.45, 22.45, 2
Babanusa, 11.33, 27.82, 2
Sennar, 13.55, 33.62, 2
South Sudan, 7.0, 30.0, 0
Juba, 4.85, 31.58, 2
`,
  africa: `
Mali, 17.6, -2.0, 0
Bamako, 12.64, -8.0, 2
Timbuktu, 16.77, -3.0, 2
Gao, 16.27, -0.04, 2
Kidal, 18.44, 1.41, 2
Burkina Faso, 12.24, -1.56, 0
Ouagadougou, 12.37, -1.52, 2
Djibo, 14.1, -1.63, 2
Niger, 17.6, 8.1, 0
Niamey, 13.51, 2.11, 2
Nigeria, 9.1, 8.7, 0
Maiduguri, 11.85, 13.16, 2
Borno, 11.5, 13.0, 1
Zamfara, 12.1, 6.2, 1
Abuja, 9.06, 7.49, 2
Somalia, 5.15, 46.2, 0
Mogadishu, 2.046, 45.318, 2
Kismayo, -0.36, 42.55, 2
Puntland, 8.5, 49.0, 1
Ethiopia, 9.15, 40.49, 0
Addis Ababa, 9.03, 38.74, 2
Tigray, 14.03, 38.32, 1
Mekelle, 13.5, 39.47, 2
Amhara, 11.6, 38.0, 1
Gondar, 12.6, 37.47, 2
Bahir Dar, 11.59, 37.39, 2
DRC|DR Congo|Democratic Republic of the Congo|Congo, -2.88, 23.66, 0
Goma, -1.68, 29.22, 2
Bukavu, -2.51, 28.86, 2
Kinshasa, -4.44, 15.27, 2
North Kivu, -0.79, 29.05, 1
South Kivu, -3.0, 28.3, 1
Ituri, 1.6, 29.4, 1
Bunia, 1.56, 30.25, 2
Uvira, -3.4, 29.14, 2
Rwanda, -1.94, 29.87, 0
Kigali, -1.95, 30.06, 2
Mozambique, -18.67, 35.53, 0
Cabo Delgado, -12.33, 39.32, 1
Libya, 26.3, 17.2, 0
Benghazi, 32.12, 20.09, 2
Misrata, 32.38, 15.09, 2
Chad, 15.45, 18.73, 0
N'Djamena, 12.13, 15.06, 2
Cameroon, 7.37, 12.35, 0
Central African Republic, 6.61, 20.94, 0
Bangui, 4.39, 18.56, 2
`,
  asia: `
Myanmar|Burma, 21.9, 95.96, 0
Yangon, 16.84, 96.17, 2
Mandalay, 21.96, 96.09, 2
Naypyidaw|Naypyitaw, 19.76, 96.13, 2
Rakhine, 20.1, 93.5, 1
Sittwe, 20.15, 92.9, 2
Shan State, 21.5, 98.0, 1
Kachin, 25.85, 97.44, 1
Myawaddy, 16.69, 98.51, 2
Lashio, 22.94, 97.75, 2
Kashmir, 34.08, 74.8, 1
Srinagar, 34.08, 74.8, 2
Pahalgam, 34.02, 75.32, 2
Jammu, 32.73, 74.86, 2
Pakistan, 30.38, 69.35, 0
Islamabad, 33.68, 73.05, 2
Rawalpindi, 33.6, 73.04, 2
Lahore, 31.55, 74.34, 2
Karachi, 24.86, 67.0, 2
Peshawar, 34.01, 71.58, 2
Quetta, 30.18, 66.98, 2
Balochistan, 28.49, 65.1, 1
Khyber Pakhtunkhwa, 34.95, 72.33, 1
Waziristan, 32.3, 69.8, 1
Afghanistan, 33.94, 67.71, 0
Kabul, 34.55, 69.21, 2
Kandahar, 31.63, 65.71, 2
India, 20.6, 78.96, 0
New Delhi|Delhi, 28.61, 77.21, 2
Amritsar, 31.63, 74.87, 2
Taiwan, 23.7, 121.0, 0
Taipei, 25.03, 121.56, 2
Taiwan Strait, 24.5, 119.5, 1
South China Sea, 12.0, 114.0, 1
Scarborough Shoal, 15.15, 117.76, 2
Second Thomas Shoal, 9.74, 115.86, 2
Philippines, 12.9, 121.8, 0
Manila, 14.6, 120.98, 2
North Korea, 40.34, 127.51, 0
Pyongyang, 39.04, 125.76, 2
South Korea, 35.9, 127.77, 0
Seoul, 37.57, 126.98, 2
Thailand, 15.87, 100.99, 0
Bangkok, 13.76, 100.5, 2
Cambodia, 12.57, 104.99, 0
Phnom Penh, 11.56, 104.93, 2
China, 35.86, 104.2, 0
Beijing, 39.9, 116.4, 2
Japan, 36.2, 138.25, 0
Tokyo, 35.68, 139.69, 2
`,
  americas: `
Haiti, 18.97, -72.29, 0
Port-au-Prince, 18.594, -72.307, 2
Venezuela, 6.42, -66.59, 0
Caracas, 10.48, -66.9, 2
Colombia, 4.57, -74.3, 0
Bogota|Bogotá, 4.71, -74.07, 2
Catatumbo, 8.6, -73.0, 1
Ecuador, -1.83, -78.18, 0
Guayaquil, -2.17, -79.92, 2
Quito, -0.18, -78.47, 2
Mexico, 23.63, -102.55, 0
Sinaloa, 25.0, -107.5, 1
Culiacan|Culiacán, 24.8, -107.39, 2
Caribbean, 15.0, -75.0, 1
`,
};

const BY_ALIAS = new Map<string, Place>();
for (const [theatre, block] of Object.entries(GAZETTEER) as [Theatre, string][]) {
  for (const line of block.trim().split('\n')) {
    const [names, lat, lng, precision] = line.split(',').map((s) => s.trim());
    const aliases = names.split('|');
    const place: Place = { name: aliases[0], lat: +lat, lng: +lng, precision: +precision as Precision, theatre };
    for (const a of aliases) BY_ALIAS.set(a.toLowerCase(), place);
  }
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Longest names first so "Gaza City" wins over "Gaza" and "South Sudan" over "Sudan".
const PLACE_RE = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:${[...BY_ALIAS.keys()].sort((a, b) => b.length - a.length).map(escape).join('|')})(?![\\p{L}\\p{N}])`,
  'giu',
);

export function placeByName(name: string): Place | undefined {
  return BY_ALIAS.get(name.toLowerCase());
}

function bestIn(text: string): Place | undefined {
  let best: Place | undefined;
  for (const m of text.matchAll(PLACE_RE)) {
    const p = BY_ALIAS.get(m[0].toLowerCase());
    if (!p) continue;
    // The most specific place wins; among cities the first one named (usually where it happened),
    // among countries the last one ("Iran fires missiles at Israel" → Israel).
    if (!best || p.precision > best.precision || (p.precision === 0 && best.precision === 0)) best = p;
  }
  return best;
}

/** Finds where an event happened: the most specific place in the headline, else in the body. */
export function locate(title: string, summary = ''): Place | undefined {
  const inTitle = bestIn(title);
  if (inTitle && inTitle.precision > 0) return inTitle;
  const inBody = summary ? bestIn(summary) : undefined;
  // A city in the body refines a country in the headline only if it is in the same theatre.
  if (inBody && inBody.precision > (inTitle?.precision ?? -1) && (!inTitle || inBody.theatre === inTitle.theatre)) {
    return inBody;
  }
  return inTitle ?? inBody;
}

export type Category =
  | 'siren'
  | 'missile'
  | 'drone'
  | 'airstrike'
  | 'artillery'
  | 'explosion'
  | 'naval'
  | 'aircraft'
  | 'clash'
  | 'casualties'
  | 'fire'
  | 'politics'
  | 'other';

export interface CategoryDef {
  id: Category;
  label: string;
  /** MaterialCommunityIcons glyph. */
  icon: string;
  color: string;
}

export const CATEGORIES: CategoryDef[] = [
  { id: 'siren', label: 'Sirens', icon: 'alarm-light', color: '#ff3b3b' },
  { id: 'missile', label: 'Missiles & rockets', icon: 'rocket-launch', color: '#ff5252' },
  { id: 'drone', label: 'Drones', icon: 'drone', color: '#ff8a3d' },
  { id: 'airstrike', label: 'Airstrikes', icon: 'bomb', color: '#ff6b6b' },
  { id: 'artillery', label: 'Shelling', icon: 'tank', color: '#f5c542' },
  { id: 'explosion', label: 'Explosions', icon: 'flash', color: '#ffb347' },
  { id: 'naval', label: 'Naval', icon: 'ferry', color: '#4ea1ff' },
  { id: 'aircraft', label: 'Aircraft', icon: 'airplane', color: '#7fc8ff' },
  { id: 'clash', label: 'Fighting', icon: 'pistol', color: '#ff9f43' },
  { id: 'casualties', label: 'Casualties', icon: 'skull', color: '#e0e0e0' },
  { id: 'fire', label: 'Fires', icon: 'fire', color: '#ff7a1a' },
  { id: 'politics', label: 'Politics', icon: 'bullhorn', color: '#9aa4b2' },
  { id: 'other', label: 'Other', icon: 'map-marker', color: '#8b95a3' },
];

export const CATEGORY_BY_ID = Object.fromEntries(CATEGORIES.map((c) => [c.id, c])) as Record<
  Category,
  CategoryDef
>;

// Checked in order; the first match wins.
const CATEGORY_RES: [Category, RegExp][] = [
  ['siren', /\b(?:sirens?|red alert|air raid alert|air alert|rocket alert)\b|🚨/i],
  ['drone', /\b(?:drones?|uavs?|shaheds?|geran|loitering munitions?|kamikaze)\b/i],
  ['missile', /\b(?:missiles?|ballistic|rockets?|interceptors?|intercept(?:ed|ion|s)?|iron dome|iskander|kinzhal|himars|atacms|storm shadow|tomahawk)\b/i],
  ['airstrike', /\b(?:air ?strikes?|airstrikes?|air raids?|bomb(?:s|ing|ed|ings)?|warplanes?|glide bombs?|kabs?)\b/i],
  ['artillery', /\b(?:shell(?:ing|ed|s)?|artillery|mortars?|howitzers?|mlrs|grad)\b/i],
  ['explosion', /\b(?:explosions?|blasts?|detonat(?:ion|ed)|explosive)\b|💥/i],
  ['naval', /\b(?:ships?|vessels?|tankers?|warships?|frigates?|navy|naval|ukmto|maritime)\b/i],
  ['aircraft', /\b(?:aircraft|jets?|helicopters?|f-\d+|su-\d+|shot down|airspace)\b/i],
  ['clash', /\b(?:clashes|fighting|gunfire|firefight|ambush(?:ed)?|raids?|assault|offensive|advance[sd]?|captured?|liberated|gunmen|shootings?|attack(?:s|ed)?)\b/i],
  ['casualties', /\b(?:killed|dead|deaths?|wounded|injured|casualties|died)\b/i],
  ['fire', /\b(?:fires?|blaze|burning|ablaze)\b|🔥/i],
  ['politics', /\b(?:ceasefire|truce|talks|negotiat\w*|sanctions?|president|minister|summit|diplomat\w*|un security council|says|said)\b/i],
];

export function categoryOf(text: string): Category {
  for (const [id, re] of CATEGORY_RES) if (re.test(text)) return id;
  return 'other';
}
