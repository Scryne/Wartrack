import { describe, expect, it } from "vitest";
import { detectSeverity, eventTypeFor } from "../src/lib/severity";

/** Headlines are real ones the old keyword rule scored 5 or missed (November 2026 feed). */
describe("severity measures what happened, not what is mentioned", () => {
  it.each([
    "Trump says victory over Iran 'at hand', stress that Tehran will 'never have a nuclear weapon'",
    "Iran rejects nuclear talks despite ongoing mediation with US",
    "IAEA raises alarm over Iranian enrichment plant it has never inspected",
    "Israel denies pressing Trump for Iran strikes amid diplomatic push",
    "Iran develops new ballistic missile variants, US think tanks say",
    "North Korea launches missiles as Trump seeks to rekindle nuclear talks"
  ])("a statement or a programme is not a critical 5: %s", (title) => {
    expect(detectSeverity(title)).toBeLessThan(5);
  });

  it("caps talk about weapons and nuclear sites at 3", () => {
    expect(detectSeverity("Iran rejects nuclear talks despite ongoing mediation with US")).toBe(3);
    expect(detectSeverity("Trump threatens missile strikes on Iran")).toBe(3);
  });

  it.each([
    ["Two Italians killed in Iranian drone attack on Kuwait's 'vital site'", 4],
    ["Drones intercepted over Riyadh", 4],
    ["Suriye'de hava saldırısı: 3 kişi öldü", 4],
    ["Airstrike kills 34 people in Gaza City", 5],
    ["Missile strike hits Bushehr nuclear reactor", 5],
    ["Attack on Saudi's Jazan refinery kills one person, disrupts operations", 4],
    ["Settlers smash foundations of Palestinian family's homes in West Bank", 3],
    ["US deploys extra aircraft carrier to the Gulf", 2]
  ] as const)("%s → %i", (title, expected) => {
    expect(detectSeverity(title)).toBe(expected);
  });

  it("does not find a raid in 'afraid', a rocket in 'skyrocketing' or an atom in 'anatomy'", () => {
    expect(detectSeverity("Residents afraid as prices skyrocket")).toBe(1);
    expect(detectSeverity("Anatomy of a coalition")).toBe(1);
  });

  // Real items from Middle East Eye and The New Arab: the bulletin was the
  // brief's "Kritik gelişme" at 5/5 because one of its lines was grave.
  it.each([
    ["Morning update", "Here are key developments:\n*The IRGC said four tankers exploded in the Strait of Hormuz.\n*An Israeli air strike killed 24 people in Gaza."],
    ["A year of ongoing genocide and survival: Gaza 2026 in pictures", "Israel has continued its daily bombardment and killing in 2026."],
    ["Golden Dome is infeasible: how missile defence fails - analysis", "Nuclear missiles hit their target; 40 people were killed in the test case."],
    ["2026 in review: Wars, elections and the year’s biggest stories", "From the US raid in Venezuela to its strike on Cuba, dozens killed."],
    ["Günün özeti", "Gazze'de hava saldırısı: 30 kişi öldü."]
  ])("a bulletin, picture story or analysis is not the event it retells: %s", (title, description) => {
    expect(detectSeverity(title, description)).toBeLessThan(4);
  });

  it.each([
    ["Tehran is a different beast now", "It died in the fires with the supreme leader, killed in an air strike."],
    ["Israeli military closing West Bank crossings before elections", "The move follows a gun attack that killed two soldiers."],
    ["Widow of Israeli murdered in Egypt terror attack dies after three years of anguish", "Her husband was murdered in 2023."],
    ["Trump reportedly mulling new attacks on Iran", "Earlier strikes killed two people."]
  ])("background violence does not make a headline critical: %s", (title, description) => {
    expect(detectSeverity(title, description)).toBe(3);
  });

  it.each([
    ["Overnight in Gaza", "Israeli air strikes killed at least 34 people, hospitals said.", 5],
    ["Beirut explosion: what we know", "An air strike killed 25 people.", 5],
    ["A year after the ceasefire, Israeli strike kills six in Gaza", "", 4],
    ["Live: Russia struck Kharkiv, killing child", "Drones struck the city.", 4],
    ["Iran says Israel assassinated scientist", "He was killed in a vehicle explosion.", 4]
  ] as const)("grave news keeps its weight whatever the headline's form: %s", (title, description, expected) => {
    expect(detectSeverity(title, description)).toBe(expected);
  });

  it("reads a running total as background, not as this event's toll", () => {
    expect(detectSeverity("Israeli strike kills two in Gaza", "More than 1,900 killed since the ceasefire began.")).toBe(4);
  });

  it("labels nuclear news without an attack as nuclear", () => {
    expect(eventTypeFor(3, "Iran builds new enrichment plant")).toBe("nükleer");
    expect(eventTypeFor(3, "Clashes in Hebron")).toBe("çatışma");
    expect(eventTypeFor(4, "Drone strike")).toBe("kritik");
  });
});
