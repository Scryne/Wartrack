/**
 * Where a story happens, read from its headline and summary.
 *
 * This used to take the first gazetteer word found anywhere in title and
 * summary together, longest word first. Three kinds of error came out of that:
 *
 *  - a name that is not the place: "Yair Golan" landed on the Golan Heights,
 *    "The Jerusalem Post" in Jerusalem, Ayatollah Sistani in Sistan;
 *  - a capital standing for its government: "Explosions in Hormuz" went to
 *    Tehran because the summary said mediators had arrived there;
 *  - a person without a country: "Khamenei threatens US and Israel" was a story
 *    in Israel, the only country the headline spells out.
 *
 * So every mention is now weighed by the evidence around it, the headline
 * outranks the summary, and people and organisations stand for their country.
 *
 * "Where" only: whether the story is about the conflict is decided separately
 * (services/relevance.service.ts).
 */

/** place: a city or a site. area: a named region. country: no finer than that. */
export type PlacePrecision = "place" | "area" | "country";

export interface Place {
  /** Gazetteer key, stable. */
  key: string;
  /** Turkish name, as the dashboard shows it. */
  name: string;
  lat: number;
  lng: number;
  precision: PlacePrecision;
  /** Gazetteer key of the country it lies in; its own for a country. */
  country: string;
}

type Spelling = string;
type Row = [key: string, name: string, lat: number, lng: number, precision: PlacePrecision, country: string, also?: Spelling[]];

const ROWS: Row[] = [
  ["israel", "İsrail", 31.0461, 34.8516, "country", "israel"],
  ["tel aviv", "Tel Aviv", 32.0853, 34.7818, "place", "israel"],
  ["jerusalem", "Kudüs", 31.7683, 35.2137, "place", "israel"],
  ["haifa", "Hayfa", 32.794, 34.9896, "place", "israel"],
  ["eilat", "Eilat", 29.5581, 34.9482, "place", "israel"],
  ["ashdod", "Aşdod", 31.8044, 34.6553, "place", "israel"],
  ["ashkelon", "Aşkelon", 31.6688, 34.5743, "place", "israel"],
  ["beersheba", "Birüssebi", 31.253, 34.7915, "place", "israel", ["be'er sheva", "beer sheva"]],
  ["kiryat shmona", "Kiryat Şmona", 33.2073, 35.5721, "place", "israel"],
  ["dimona", "Dimona", 31.07, 35.03, "place", "israel"],
  ["negev", "Necef Çölü", 30.8553, 34.9948, "area", "israel"],
  ["golan", "Golan Tepeleri", 33.0, 35.8, "area", "syria", ["golan heights"]],

  ["gaza", "Gazze", 31.5, 34.4667, "place", "palestine", ["gaza strip", "gaza city"]],
  ["rafah", "Refah", 31.2969, 34.2484, "place", "palestine"],
  ["khan younis", "Han Yunus", 31.3462, 34.3063, "place", "palestine", ["khan yunis", "khan yunus"]],
  ["west bank", "Batı Şeria", 31.9522, 35.2332, "area", "palestine"],
  ["hebron", "El Halil", 31.5326, 35.0998, "place", "palestine"],
  ["jenin", "Cenin", 32.4597, 35.3009, "place", "palestine"],
  ["nablus", "Nablus", 32.2211, 35.2544, "place", "palestine"],
  ["ramallah", "Ramallah", 31.9038, 35.2034, "place", "palestine"],
  ["bethlehem", "Beytüllahim", 31.7054, 35.2024, "place", "palestine"],
  ["tulkarm", "Tulkerim", 32.3104, 35.0286, "place", "palestine"],

  ["iran", "İran", 32.4279, 53.688, "country", "iran"],
  ["tehran", "Tahran", 35.6892, 51.389, "place", "iran"],
  ["isfahan", "İsfahan", 32.6539, 51.666, "place", "iran"],
  ["natanz", "Natanz", 33.7215, 51.7227, "place", "iran"],
  ["fordow", "Fordo", 34.8847, 50.9992, "place", "iran", ["fordo"]],
  ["bushehr", "Buşehr", 28.9684, 50.8385, "place", "iran"],
  ["kharg", "Hark Adası", 29.2487, 50.3251, "place", "iran", ["kharg island"]],
  ["tabriz", "Tebriz", 38.08, 46.2919, "place", "iran"],
  ["mashhad", "Meşhed", 36.2605, 59.6168, "place", "iran"],
  ["shiraz", "Şiraz", 29.5917, 52.5836, "place", "iran"],
  ["qom", "Kum", 34.6416, 50.8746, "place", "iran"],
  ["kermanshah", "Kirmanşah", 34.3142, 47.065, "place", "iran"],
  ["ahvaz", "Ahvaz", 31.3183, 48.6706, "place", "iran"],
  ["bandar abbas", "Bender Abbas", 27.1832, 56.2666, "place", "iran"],
  ["chabahar", "Çabahar", 25.2919, 60.643, "place", "iran"],
  ["sistan", "Sistan ve Belucistan", 29.4963, 60.8629, "area", "iran", ["baluchistan", "sistan and baluchestan"]],

  ["lebanon", "Lübnan", 33.8547, 35.8623, "country", "lebanon"],
  ["beirut", "Beyrut", 33.8938, 35.5018, "place", "lebanon"],
  ["sidon", "Sayda", 33.5571, 35.3729, "place", "lebanon"],
  ["tyre", "Sur", 33.2705, 35.2038, "place", "lebanon"],
  ["nabatieh", "Nebatiye", 33.3789, 35.4839, "place", "lebanon", ["nabatiyeh"]],
  ["baalbek", "Baalbek", 34.0047, 36.211, "place", "lebanon"],

  ["syria", "Suriye", 34.8021, 38.9968, "country", "syria"],
  ["damascus", "Şam", 33.5138, 36.2765, "place", "syria"],
  ["aleppo", "Halep", 36.2021, 37.1343, "place", "syria"],
  ["homs", "Humus", 34.7324, 36.7137, "place", "syria"],
  ["idlib", "İdlib", 35.9306, 36.6339, "place", "syria"],
  ["tartus", "Tartus", 34.8959, 35.8866, "place", "syria"],
  ["latakia", "Lazkiye", 35.5317, 35.7909, "place", "syria"],
  ["daraa", "Dera", 32.6189, 36.1021, "place", "syria", ["deraa"]],

  ["jordan", "Ürdün", 30.5852, 36.2384, "country", "jordan"],
  ["amman", "Amman", 31.9539, 35.9106, "place", "jordan"],

  ["iraq", "Irak", 33.2232, 43.6793, "country", "iraq"],
  ["baghdad", "Bağdat", 33.3152, 44.3661, "place", "iraq"],
  ["mosul", "Musul", 36.34, 43.13, "place", "iraq"],
  ["erbil", "Erbil", 36.1911, 44.0092, "place", "iraq"],
  ["kirkuk", "Kerkük", 35.4681, 44.3922, "place", "iraq"],
  ["basra", "Basra", 30.5085, 47.7804, "place", "iraq"],
  ["najaf", "Necef", 32.0259, 44.3462, "place", "iraq"],
  ["karbala", "Kerbela", 32.616, 44.0249, "place", "iraq"],

  ["yemen", "Yemen", 15.5527, 48.5164, "country", "yemen"],
  ["sanaa", "Sana", 15.3694, 44.191, "place", "yemen", ["sana'a"]],
  ["taiz", "Taiz", 13.5795, 44.0209, "place", "yemen"],
  ["aden", "Aden", 12.7855, 45.0187, "place", "yemen"],
  ["hodeidah", "Hudeyde", 14.7978, 42.9545, "place", "yemen", ["hodeida", "hudaydah"]],
  ["marib", "Marib", 15.4543, 45.3263, "place", "yemen"],

  ["red sea", "Kızıldeniz", 20.0, 38.0, "area", "sea", ["kizildeniz"]],
  ["bab el-mandeb", "Babülmendep Boğazı", 12.5833, 43.3333, "place", "sea", ["bab al-mandab", "mandeb"]],
  ["gulf of aden", "Aden Körfezi", 12.3, 47.5, "area", "sea"],
  ["hormuz", "Hürmüz Boğazı", 26.5, 56.25, "place", "sea"],
  ["gulf of oman", "Umman Denizi", 24.9, 58.4, "area", "sea"],
  ["gulf", "Basra Körfezi", 26.9, 51.4, "area", "sea", ["persian gulf", "arabian gulf"]],

  ["saudi", "Suudi Arabistan", 23.8859, 45.0792, "country", "saudi", ["saudi arabia"]],
  ["riyadh", "Riyad", 24.6877, 46.7219, "place", "saudi"],
  ["jeddah", "Cidde", 21.4858, 39.1925, "place", "saudi"],
  ["jazan", "Cizan", 16.8892, 42.5511, "place", "saudi", ["jizan"]],
  ["qatar", "Katar", 25.3548, 51.1839, "country", "qatar"],
  ["doha", "Doha", 25.2854, 51.531, "place", "qatar"],
  ["bahrain", "Bahreyn", 26.0667, 50.5577, "country", "bahrain"],
  ["kuwait", "Kuveyt", 29.3759, 47.9774, "country", "kuwait"],
  ["uae", "Birleşik Arap Emirlikleri", 23.7, 54.2, "country", "uae", ["emirates", "united arab emirates"]],
  ["abu dhabi", "Abu Dabi", 24.4539, 54.3773, "place", "uae"],
  ["dubai", "Dubai", 25.2048, 55.2708, "place", "uae"],
  ["oman", "Umman", 21.4735, 55.9754, "country", "oman"],
  ["muscat", "Maskat", 23.588, 58.3829, "place", "oman"],

  ["turkey", "Türkiye", 38.9637, 35.2433, "country", "turkey", ["türkiye", "turkiye"]],
  ["ankara", "Ankara", 39.9334, 32.8597, "place", "turkey"],
  ["istanbul", "İstanbul", 41.0082, 28.9784, "place", "turkey"],
  ["egypt", "Mısır", 26.8206, 30.8025, "country", "egypt"],
  ["cairo", "Kahire", 30.0444, 31.2357, "place", "egypt"],
  ["suez", "Süveyş", 29.9668, 32.5498, "place", "egypt"],
  ["cyprus", "Kıbrıs", 35.1264, 33.4299, "country", "cyprus"],
  ["pakistan", "Pakistan", 30.3753, 69.3451, "country", "pakistan"]
];

const PLACES = new Map<string, Place>(ROWS.map(([key, name, lat, lng, precision, country]) => [key, { key, name, lat, lng, precision, country }]));

/** Nationality words: who acts, not where. */
const DEMONYMS: Record<string, string> = {
  "israelis?": "israel",
  "iranians?": "iran",
  lebanese: "lebanon",
  "syrians?": "syria",
  "jordanians?": "jordan",
  "iraqis?": "iraq",
  "yemenis?": "yemen",
  "qataris?": "qatar",
  "bahrainis?": "bahrain",
  "kuwaitis?": "kuwait",
  "emiratis?": "uae",
  "omanis?": "oman",
  turkish: "turkey",
  "egyptians?": "egypt",
  "cypriots?": "cyprus",
  "pakistanis?": "pakistan",
  "gazans?": "gaza",
  "baluch(?:i|is)?": "sistan"
};

/** People and organisations stand for the country they act for. */
const ACTORS: Record<string, string> = {
  "khamenei|pezeshkian|arag(?:h)?chi|ghalibaf|qalibaf|larijani": "iran",
  "irgc|revolutionary guards?|quds force": "iran",
  "netanyahu|eisenkot|lapid|smotrich|ben[- ]gvir|yair golan|herzog|hagari": "israel",
  "idf|knesset|shin bet|mossad|likud": "israel",
  "hezbollah|hizbullah|nasrallah": "lebanon",
  "houthis?": "yemen",
  hamas: "gaza",
  "erdo[gğ]an": "turkey",
  "sharaa|assad": "syria",
  "kata'?ib hezbollah|harakat hezbollah|al-nujaba|sistani|moqtada al-sadr|muqtada al-sadr": "iraq",
  "bin salman": "saudi",
  "el-sisi|al-sisi": "egypt"
};

/** Armed groups place a story by themselves; a politician's name needs the region named somewhere too. */
const ARMED_GROUP = /hezbollah|hizbullah|houthi|hamas|nujaba|irgc|revolutionary guard|quds force/i;

/**
 * Names that contain a place name and are not that place. Blanked before the
 * search, or replaced by what they do stand for.
 */
const DECOYS: [RegExp, string][] = [
  // Publications quoting themselves and each other.
  [/\b(?:the )?jerusalem post\b|\biran int(?:ernationa|')l\b|\btimes of israel\b|\bgulf news\b|\bdaily (?:pakistan|jordan)\b/gi, ""],
  // Clubs, airlines, universities.
  [/\b(?:beitar|hapoel|maccabi) (?:jerusalem|tel aviv|haifa|be'?er ?sheva|beersheba)\b/gi, "Israeli"],
  [/\buniversity of the negev\b|\btel aviv university\b/gi, "Israeli university"],
  [/\bqatar airways\b/gi, "Qatari airline"],
  [/\briyadh air\b/gi, "Saudi airline"],
  [/\bemirates (?:stadium|cup|flights?|airlines?)\b/gi, ""],
  // Other places with the same name.
  [/\bgulf of (?:mexico|america|guinea|thailand|tonkin|california|alaska|finland|bothnia)\b|\bgulf (?:coast|stream)\b/gi, ""],
  [/\b(?:lebanon|bethlehem|hebron|cairo|damascus|jordan|palestine), (?:pa|pennsylvania|ohio|tennessee|kentucky|illinois|georgia|maryland|minnesota|texas|new hampshire)\b/gi, ""],
  // The bird.
  [/\b(?:roast(?:ed)?|thanksgiving|christmas|cold|frozen|wild) turkeys?\b|\bturkey (?:dinner|sandwich(?:es)?|breast|recipe|farm(?:s|ers?)?|leftovers)\b/gi, ""],
  // People whose name is a place.
  [/\b(?:michael|jim|vernon|deandre|barbara|eddie|neil|air) jordan\b|\bjordan (?:bardella|peterson|henderson|pickford|spieth|chiles|ayew|larmour|belfort|poole|clarkson|love|peele)\b/gi, ""],
  [/\bjoseph muscat\b|\baden (?:duale|barre|hassan|markram)\b|\bisrael (?:adesanya|folau)\b/gi, ""]
];

/** "Golan" is the politician unless the text treats it as ground. */
const GOLAN_PERSON = /\bgolan(?=(?:'s)? (?:says?|said|tells?|told|warns?|calls?|slams?|vows?|urges?|accuses?|attacks|claims?|wants|rejects?|responds?|blasts?|criticizes|party|will|has|is)\b|:|,? (?:chairman|leader|chief))|(?<=\b(?:yair|mk|democrats|chairman|leader|minister|general|gen\.|and|with|by|to) )golan\b(?! heights)/gi;

/** Elsewhere: a headline set there is not placed by a nationality it mentions. */
const ELSEWHERE =
  "cuba|havana|ukraine|kyiv|russia|moscow|china|beijing|taiwan|india|new delhi|afghanistan|kabul|sudan|khartoum|libya|somalia|ethiopia|eritrea|france|paris|lyon|germany|berlin|britain|uk|london|england|scotland|ireland|dublin|italy|rome|spain|madrid|greece|athens|poland|netherlands|amsterdam|belgium|brussels|austria|vienna|switzerland|geneva|sweden|canada|toronto|australia|sydney|japan|tokyo|korea|mexico|brazil|argentina|venezuela|colombia|bangkok|thailand|georgia|armenia|azerbaijan|baku|new york|washington|texas|florida|miami|california|michigan|colorado|chicago|europe|africa";

const QUALIFIER =
  "(?:the |a |an |occupied |israeli-occupied |central |northern |southern |eastern |western |north |south |east |west |northeastern |northwestern |southeastern |southwestern |downtown |greater |coastal |war-torn |besieged |neighbou?ring |nearby |iran's |iraq's |syria's |yemen's |lebanon's |israel's |houthi-held |port of |city of |town of |strait of |gulf of |outskirts of |suburbs of )*";
/** "in", "near", "south of": the text says it is there. */
const LOCATIVE = new RegExp(
  `(?:\\b(?:in|at|near|off|across|inside|within|around|outside|throughout|into|through|reach(?:es|ed)?|enters?|entered)|\\b(?:north|south|east|west|northeast|northwest|southeast|southwest|coast|part|parts|outskirts|suburbs|strait|port|city|town|capital|border|skies|km|kilomet(?:er|re)s|miles) (?:of|from|with)) ${QUALIFIER}$`,
  "i"
);
/** "sirens over Tel Aviv" is overhead; "tension over Iran" is about it. */
const OVERHEAD = new RegExp(`\\b(?:sirens?|drones?|missiles?|rockets?|jets?|aircraft|flights?|flew|flying|smoke|skies|seen|heard|downed|down|intercept\\w*)\\b.{0,40}\\bover ${QUALIFIER}$`, "i");
/** "strike on", "shells", "attacked": the text says it was hit. */
const TARGET = new RegExp(
  `\\b(?:(?:strikes?|attacks?|raids?|assaults?|offensives?|bombings?|bombardments?|shelling|missiles?|drones?|war|invasion|incursions?) (?:on|against|at|into)|shells?|shelled|strikes|struck|hits?|bombs|bombed|bombards?|pounds?|pounded|targets?|targeted|targeting|invades?|raids|raided|attacks|attacked) ${QUALIFIER}$`,
  "i"
);
/** "Beirut blast", "Tehran explosions": the capital itself, not its government. */
const INCIDENT_AFTER = /^(?:'s)? (?:\w+ ){0,2}(?:blasts?|explosions?|bombings?|strikes?|airstrikes?|attacks?|sirens?|protests?|airport|port|suburbs?|region|skies|streets?|neighbou?rhoods?|hospital|embassy|fire|hotel|highway)\b/i;

/** Seats of government whose bare name usually means the government. */
const CAPITALS = new Set(["tehran", "jerusalem", "beirut", "damascus", "amman", "baghdad", "sanaa", "riyadh", "doha", "abu dhabi", "muscat", "ankara", "cairo"]);

/** The Gulf states are a bloc of capitals, not a stretch of water. */
const GULF_BLOC = /^(?:-| )(?:arab |cooperation )?(?:states?|countries|nations|leaders|allies|monarchies|partners|council|capitals|officials|ministers)\b/i;

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

type Kind = "name" | "demonym" | "actor" | "elsewhere";
interface Matcher {
  pattern: RegExp;
  kind: Kind;
  key: string;
}

// Whole words only. Open suffixes were meant for "Iranian" and "Yemeni", which
// are listed above; they also matched Maribor, Ammann, Sistani and Adenauer.
const word = (source: string) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${source})(?![\\p{L}\\p{N}])`, "giu");
const MATCHERS: Matcher[] = [
  ...Object.entries(ACTORS).map(([source, key]): Matcher => ({ pattern: word(source), kind: "actor", key })),
  ...Object.entries(DEMONYMS).map(([source, key]): Matcher => ({ pattern: word(source), kind: "demonym", key })),
  ...ROWS.map(([key, , , , , , also]): Matcher => ({
    pattern: word([key, ...(also ?? [])].sort((a, b) => b.length - a.length).map(escapeRegExp).join("|")),
    kind: "name",
    key
  })),
  { pattern: word(ELSEWHERE), kind: "elsewhere", key: "" }
];

interface Mention {
  key: string;
  kind: Kind;
  text: string;
  start: number;
  end: number;
  /** How firmly the text puts the story there. */
  weight: number;
}

const WEIGHT = {
  placeAt: 100,
  placeHit: 95,
  countryAt: 90,
  countryHit: 85,
  placeNamed: 80,
  countryNamed: 60,
  nationalityHit: 55,
  nationality: 50
} as const;

function weigh(text: string, match: { index: number; length: number }, kind: Kind, key: string): { key: string; weight: number } {
  const before = text.slice(0, match.index);
  const at = LOCATIVE.test(before) || OVERHEAD.test(before);
  const hit = !at && TARGET.test(before);
  if (kind === "elsewhere") return { key, weight: at ? WEIGHT.placeAt : hit ? WEIGHT.countryHit : WEIGHT.countryNamed };
  if (kind === "demonym") return { key, weight: hit ? WEIGHT.nationalityHit : WEIGHT.nationality };
  if (kind === "actor") return { key, weight: WEIGHT.countryNamed };
  const place = PLACES.get(key) as Place;
  if (place.precision === "country") return { key, weight: at ? WEIGHT.countryAt : hit ? WEIGHT.countryHit : WEIGHT.countryNamed };
  if (key === "gulf" && GULF_BLOC.test(text.slice(match.index + match.length))) return { key, weight: WEIGHT.nationality };
  if (at) return { key, weight: WEIGHT.placeAt };
  if (hit) return { key, weight: WEIGHT.placeHit };
  if (CAPITALS.has(key) && !INCIDENT_AFTER.test(text.slice(match.index + match.length))) return { key: place.country, weight: WEIGHT.countryNamed };
  return { key, weight: WEIGHT.placeNamed };
}

function mentionsIn(raw: string): Mention[] {
  let text = raw.replace(/[’‘]/g, "'");
  for (const [decoy, meaning] of DECOYS) text = text.replace(decoy, meaning);
  text = text.replace(GOLAN_PERSON, "Yair Golan").replace(/\b(yair )+yair golan\b/gi, "Yair Golan");

  const found: Mention[] = [];
  for (const { pattern, kind, key } of MATCHERS) {
    for (const match of text.matchAll(pattern)) {
      const start = match.index;
      const end = start + match[0].length;
      found.push({ kind, text: match[0], start, end, ...weigh(text, { index: start, length: match[0].length }, kind, key) });
    }
  }
  // "Kataib Hezbollah" over "Hezbollah", "Gulf of Oman" over "Oman".
  return found.filter((a) => !found.some((b) => b !== a && b.start <= a.start && b.end >= a.end && b.end - b.start > a.end - a.start));
}

/** The firmest mention; of equals, the one named first is the subject. */
function firmest(mentions: Mention[]): Mention | undefined {
  return [...mentions].sort((a, b) => b.weight - a.weight || a.start - b.start)[0];
}

/** Stories headlined "Israel" are often set in the territories it occupies. */
function liesWithin(place: Place, country: string): boolean {
  return place.country === country || (country === "israel" && place.country === "palestine");
}

/**
 * Resolve the place of a story. The headline decides; the summary answers when
 * the headline names nothing, and narrows a headline that only names a country.
 */
export function resolvePlace(title: string, description = ""): Place | null {
  const inTitle = mentionsIn(title);
  const known = inTitle.filter((m) => m.kind !== "elsewhere");
  const elsewhere = inTitle.filter((m) => m.kind === "elsewhere");
  const best = firmest(known);
  const inSummary = mentionsIn(description).filter((m) => m.kind !== "elsewhere");
  const pinned = inSummary.filter((m) => m.weight >= WEIGHT.placeHit).sort((a, b) => a.start - b.start);

  const namesTheRegion = [...known, ...inSummary].some((m) => m.kind !== "actor" || ARMED_GROUP.test(m.text));
  if (!namesTheRegion) return null;

  if (!best) {
    const answer = elsewhere.length > 0 ? pinned[0] : firmest(inSummary);
    return answer ? (PLACES.get(answer.key) ?? null) : null;
  }
  // "Israeli flags burned in Lyon": the nationality is not the place.
  if (best.weight < WEIGHT.countryNamed && elsewhere.some((m) => m.weight >= WEIGHT.countryHit)) return null;

  const place = PLACES.get(best.key);
  if (!place) return null;
  if (place.precision !== "country") return place;
  const named = known.find((m) => m.weight >= WEIGHT.placeNamed && PLACES.get(m.key)?.precision !== "country" && PLACES.get(m.key)?.country === place.key);
  if (named) return PLACES.get(named.key) as Place;
  const finer = pinned.map((m) => PLACES.get(m.key)).find((p) => p !== undefined && liesWithin(p, place.key));
  return finer ?? place;
}

/** Coordinates of the place `text` is set in, exactly as the gazetteer has them. */
export function extractGeoFromText(text: string, description = ""): [number, number] | null {
  const place = resolvePlace(text, description);
  return place ? [place.lat, place.lng] : null;
}

const coordinateKey = (lat: number, lng: number) => `${lat.toFixed(4)},${lng.toFixed(4)}`;
const BY_COORDINATE = new Map([...PLACES.values()].map((place) => [coordinateKey(place.lat, place.lng), place]));

/** The gazetteer place stored coordinates came from; null for a hand-entered point. */
export function placeAt(lat: number | null | undefined, lng: number | null | undefined): Place | null {
  return typeof lat === "number" && typeof lng === "number" ? (BY_COORDINATE.get(coordinateKey(lat, lng)) ?? null) : null;
}

/**
 * What the coordinates stand for: "İran" with precision "country" is a story
 * about Iran, not one that happened in the desert at 32.4° N. Null when the
 * coordinates did not come from the gazetteer.
 */
export function describePlace(row: { lat?: number | null; lng?: number | null }) {
  const place = placeAt(row.lat, row.lng);
  return { placeName: place?.name ?? null, placePrecision: place?.precision ?? null };
}

/** An event row as clients receive it, over HTTP and over the socket alike. */
export function withPlace(row: unknown): Record<string, unknown> {
  const event = row as Record<string, unknown> & { lat?: number | null; lng?: number | null };
  return { ...event, ...describePlace(event) };
}
