import { describePlace, extractGeoFromText, placeAt, resolvePlace } from "../src/lib/geoExtract";

/** D6: coordinates must be the true gazetteer value, not randomised. */
describe("extractGeoFromText", () => {
  it("returns the exact gazetteer coordinate, with no jitter", () => {
    // Natanz: [33.7215, 51.7227] in GEO_MAP.
    expect(extractGeoFromText("Strike reported near Natanz facility")).toEqual([
      33.7215, 51.7227
    ]);
  });

  it("is deterministic across repeated calls", () => {
    const text = "Explosion reported in Tehran";
    const results = Array.from({ length: 20 }, () => extractGeoFromText(text));

    for (const result of results) {
      expect(result).toEqual(results[0]);
    }
  });

  it("prefers the longest matching key", () => {
    // "tel aviv" (8 chars) must beat "israel" (6) when both appear.
    expect(extractGeoFromText("Israel: sirens over Tel Aviv")).toEqual([32.0853, 34.7818]);
  });

  it("is case-insensitive", () => {
    expect(extractGeoFromText("BEIRUT blast")).toEqual(extractGeoFromText("beirut blast"));
  });

  it("returns null when nothing matches", () => {
    expect(extractGeoFromText("Local council approves budget")).toBeNull();
  });

  it("resolves maritime choke points and strategic regional locations", () => {
    expect(extractGeoFromText("Vessel attacked in Bab el-Mandeb strait")).toEqual([12.5833, 43.3333]);
    expect(extractGeoFromText("Naval facility activity near Tartus")).toEqual([34.8959, 35.8866]);
    expect(extractGeoFromText("Facility status report from Dimona")).toEqual([31.0700, 35.0300]);
  });
  it("matches place names at a word boundary, not inside other words", () => {
    expect(extractGeoFromText("Albania: protest in Tirana")).toBeNull();
    expect(extractGeoFromText("A woman was honoured at the ceremony")).toBeNull();
    expect(extractGeoFromText("Iranian drones over the strait")).toEqual([32.4279, 53.688]);
    expect(extractGeoFromText("Omani mediators arrive")).toEqual([21.4735, 55.9754]);
  });

  it("no longer maps any strait to Hormuz", () => {
    expect(extractGeoFromText("Warships transit the Taiwan Strait")).toBeNull();
    expect(extractGeoFromText("Tanker seized in the Strait of Hormuz")).toEqual([26.5, 56.25]);
  });

  it("knows West Bank and Gulf places the feeds actually name", () => {
    expect(extractGeoFromText("Israeli assault displaces thousands in Hebron")).toEqual([31.5326, 35.0998]);
    expect(extractGeoFromText("Drone strike near Hodeidah port")).toEqual([14.7978, 42.9545]);
  });
});

const where = (title: string, description = "") => resolvePlace(title, description)?.key ?? null;

/** Every headline below was collected from the feeds and stood in the wrong place. */
describe("a name is not always the place it contains", () => {
  it.each([
    ["Democrats chairman Yair Golan: Netanyahu lacks public trust to renew Iran war", "", "israel"],
    ["Netanyahu must not be allowed to lead Israel through another Iran war, Golan says", "", "israel"],
    ["US midterm elections 2026: Four key House races", "Ahead of the elections, here are The Jerusalem Post's key races", null],
    ["Israeli soccer fans target Arab lawmaker in chants", "Seen in the Beitar Jerusalem stands during a match", "israel"],
    ["Tel Aviv University honors US envoy", "", "israel"],
    ["Iran International's correspondent wins award", "", null],
    ["Ayatollah Sistani calls for calm in Baghdad", "", "baghdad"],
    ["Sistani urges militias to disarm, Iraqi officials say", "", "iraq"],
    ["Iraqi forces enter Kataib Hezbollah's stronghold", "", "iraq"],
    ["Jordan Bardella faces new allegations", "", null],
    ["Michael Jordan sells his stake", "", null],
    ["Joseph Muscat goes on trial in Malta", "", null],
    ["Explosion on an oil platform in the Gulf of Mexico", "", null],
    ["Recall for frozen turkey breast", "", null],
    ["Train derails in Lebanon, Pennsylvania", "", null],
    ["Slovenia's Maribor beats Ammann", "", null]
  ])("%s", (title, description, key) => expect(where(title, description)).toBe(key));

  it("still finds the places those names belong to", () => {
    expect(where("Syria receives bodies of six men killed near Golan Heights")).toBe("golan");
    expect(where("Israeli tanks move in the occupied Golan")).toBe("golan");
    expect(where("Jordan says it stopped an armed group of 14 at its border")).toBe("jordan");
    expect(where("Houthi missile lands near Aden")).toBe("aden");
  });
});

describe("the headline says where; the summary only helps", () => {
  it.each([
    ["Explosions in Hormuz as Trump says Iran 'wants to talk'", "Qatari mediators arrive in Tehran as Washington considers strikes", "hormuz"],
    ["Yemen's Houthis say they struck tanker at Saudi port", "The refinery in Jazan is located on the Red Sea", "jazan"],
    ["Israeli helicopter fire wounds civilian in Syria's Daraa", "", "daraa"],
    ["Israeli drone strikes Syrian passenger bus in north Lebanon", "Allegedly carrying weapons destined for Hezbollah", "lebanon"],
    ["Israel's assault displaces thousands in Hebron", "Raids continue across the West Bank", "hebron"],
    ["Morning update", "The minister said the Strait of Hormuz could be reopened", "hormuz"]
  ])("%s", (title, description, key) => expect(where(title, description)).toBe(key));

  it("narrows a country to a place inside it, never to one outside", () => {
    expect(where("Lebanon braces for a turbulent new year", "A strike south of Beirut killed two")).toBe("beirut");
    expect(where("Iraq moves to absorb militias into state forces", "Talks were held in Tehran")).toBe("iraq");
  });

  it("reads a capital as the government unless the text is standing in it", () => {
    expect(where("Tehran says demands still block talks")).toBe("iran");
    expect(where("Second scientist killed in car bombing near Tehran")).toBe("tehran");
    expect(where("Hezbollah lawmaker blames Beirut explosions on factory fire")).toBe("beirut");
  });

  it("does not take a subject for a location", () => {
    expect(where("Iraq orders arrest of provincial leader amid tensions over Iran ties")).toBe("iraq");
    expect(where("Houthi drone intercepted over Riyadh region")).toBe("riyadh");
  });
});

describe("people and organisations stand for their country", () => {
  it.each([
    ["'Only we will decide when it ends': Khamenei threatens US and Israel", "iran"],
    ["Khamenei: IRGC will have 'immediate, unrestricted response' to any US, Israeli threats", "iran"],
    ["Iran's Khamenei warns US and Israel against new attacks", "iran"],
    ["Netanyahu's fight to stay in power puts Iran back in the picture", "israel"],
    ["Hezbollah denies weapons on bus hit by Israel", "lebanon"],
    ["Houthis threaten new attacks", "yemen"]
  ])("%s", (title, key) => expect(where(title)).toBe(key));

  it("does not place a politician's name on its own in the theatre", () => {
    expect(where("Netanyahu lawyer's firm paid by key trial witness")).toBeNull();
  });
});

describe("a nationality is not a location", () => {
  it.each(["Israeli, US flags burned in Lyon as economic protests turn violent", "Israeli arrested in Thailand over drugs"])("%s", (title) => expect(where(title)).toBeNull());
  it("keeps the country a strike elsewhere is about only when the headline names it", () => {
    expect(where("US strikes Cuba; Trump vows crushing response", "Iran condemns the attack")).toBeNull();
  });
});

describe("place names and precision", () => {
  it("says whether the point is a place, an area or a whole country", () => {
    expect(describePlace({ lat: 32.4279, lng: 53.688 })).toEqual({ placeName: "İran", placePrecision: "country" });
    expect(describePlace({ lat: 20, lng: 38 })).toEqual({ placeName: "Kızıldeniz", placePrecision: "area" });
    expect(describePlace({ lat: 35.6892, lng: 51.389 })).toEqual({ placeName: "Tahran", placePrecision: "place" });
  });
  it("claims nothing about a point entered by hand", () => {
    expect(placeAt(35.7, 51.4)).toBeNull();
    expect(describePlace({ lat: null, lng: null })).toEqual({ placeName: null, placePrecision: null });
  });
});
