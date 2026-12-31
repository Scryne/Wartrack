/**
 * How serious is what a story reports, 1 to 5.
 *
 * The scale measures armed action that has happened, because the threat level
 * is a count of severity >= 4 events. The previous version scored vocabulary:
 * the word "nuclear" alone was 5, so "Netanyahu calls for national unity" and
 * every round of talks counted as a critical attack, and unbounded patterns
 * read "afraid" as a raid and "skyrocketing prices" as a rocket.
 *
 *   5  a nuclear site was attacked, or 20+ people were killed
 *   4  a missile, air or drone attack landed or was intercepted, or people were killed
 *   3  an attack, raid or clash without those; or nuclear and weapons news
 *   2  deployments and movements
 *   1  everything else
 */
export type Severity = 1 | 2 | 3 | 4 | 5;

/** From this severity up, a story becomes an event. */
export const EVENT_SEVERITY = 3;
/** From this severity up, an event counts towards the threat level. */
export const CRITICAL_SEVERITY = 4;

// JavaScript's \b is ASCII-only, so "\bşehit" never matches. These wrap a
// pattern in Unicode-aware boundaries; suffixes stay the pattern's business.
const word = (source: string) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${source})(?![\\p{L}\\p{N}])`, "iu");
const stem = (source: string) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${source})`, "iu");

const NUCLEAR = stem(
  "nuclear|nükleer|uranium|uranyum|enrichment plant|reactors?(?![\\p{L}])|reaktör|atomic (?:bomb|energy|site|facility)|natanz|fordow|fordo(?![\\p{L}])|bushehr|dimona"
);

/** Weapons whose mention only describes an event when something happened with them. */
const WEAPON = stem("ballistic|missiles?|rockets?(?![\\p{L}])|drones?(?![\\p{L}])|uavs?(?![\\p{L}])|projectiles?|füze|roket|(?:s?iha)(?![\\p{L}])|balistik");

/** An aerial attack named as such is the event itself. */
const AERIAL_ATTACK = stem(
  "air ?strikes?|air raids?|drone (?:strike|attack)s?|missile (?:strike|attack|barrage)s?|rocket (?:attack|barrage|fire)|bombardments?|shelling|hava saldırı|füze saldırı|roket saldırı|bombardıman"
);

const ATTACK = stem(
  "attack(?:s|ed|ing)?(?![\\p{L}])|raid(?:s|ed|ing)?(?![\\p{L}])|clash(?:es|ed)?(?![\\p{L}])|explosions?|blasts?(?![\\p{L}])|ambush|gunfire|firefight|saldır|çatışma|patlama|baskın|pusu|strikes? (?:(?:on|in|against|at)(?![\\p{L}])|kill|hit|wound|injur|destroy|target)|(?:israeli|iranian|u\\.?s\\.?|american|coalition) strikes?(?![\\p{L}])|settlers? (?:smash|torch|burn|damage|attack)|forces (?:demolish|injure|kill|raid|storm|shoot)"
);

/** Something physically took place. */
const OCCURRED = word(
  "kill(?:s|ed|ing)|assassinat(?:es|ed|ion)|dead|die[sd]|deaths?|wound(?:s|ed)|injur(?:e|es|ed|ing)|hits?|struck|intercept(?:s|ed|ions?)|launch(?:es|ed)|fire[sd]|firing|explo(?:des|ded|sions?)|blasts?|destroy(?:s|ed)|bombed|bombs|damag(?:es|ed)|shot down|shoots down|down(?:s|ed)|shell(?:s|ed)|sank|sinks|pound(?:s|ed)|lands?|landed|öl(?:dü|dürüldü|ü|enler)|yaralan(?:dı|dılar)|yaralı|vur(?:du|uldu)|düşürüldü|düşürdü|engellendi|imha edildi|ateşle(?:di|ndi)|patladı|isabet etti|fırlat(?:tı|ıldı)"
);

const KILLED = word("kill(?:s|ed|ing)|assassinat(?:es|ed|ion)|dead|die[sd]|öldü|öldürüldü|hayatını kaybetti|şehit");

/**
 * A headline about what someone says, fears or intends. "Iran develops new
 * missile variants" and "Trump threatens strikes" are news, not attacks.
 */
const STATEMENT = word(
  "threat(?:s|en|ens|ened|ening)?|warn(?:s|ed|ing|ings)?|could|may|might|would|fear(?:s|ed)?|plan(?:s|ned|ning)?|talks?|negotiat\\w*|prepar(?:e|es|ed|ing)|possible|possibly|develop(?:s|ed|ing)?|mull(?:s|ed|ing)?|weigh(?:s|ed|ing)?|consider(?:s|ed|ing)?|urge[sd]?|vow(?:s|ed)?|ready|if|opinion|analysis|tehdit|uyar(?:dı|ıyor)|olası|görüşme(?:ler|leri|si)?|müzakere(?:ler|leri)?|hazırlan(?:ıyor|dı)"
);

const MOVEMENT = stem("movements?(?![\\p{L}])|deploy(?:s|ed|ment|ments)?(?![\\p{L}])|mobili[sz]ation|intikal|konuşlan|sevkiyat|hareketlilik");

/**
 * Bulletins, picture stories, year reviews and explainers. Their text strings
 * together many events, or old ones, and each has a story of its own; read as
 * one event, a "Morning update" inherits the worst line in it.
 */
const ROUNDUP = [
  word("(?:morning|midday|afternoon|evening|daily|nightly|weekly|weekend) (?:update|brief(?:ing)?|digest|bulletin|round-?up|wrap)"),
  word("in (?:pictures|photos|numbers|charts|maps)|(?:day|week|month|year|20\\d\\d) in (?:review|photos|pictures)|photo (?:essay|gallery)|round-?up|recap|timeline|explain(?:ed|er)|things to know|key takeaways"),
  word("(?:sabah|akşam|öğle|gün sonu|haftalık) (?:bülteni|özeti)|günün (?:özeti|fotoğrafları)|haftanın (?:özeti|fotoğrafları)|fotoğraflarla|(?:\\d+|beş|on) soruda|zaman çizelgesi"),
  /^(?:how|why|opinion|analysis|podcast)(?![\p{L}\p{N}])|[-–—|:]\s*(?:opinion|analysis|explainer|analiz|görüş)\s*$/iu
];

/**
 * A story about the anniversary or the aftermath of something years old,
 * unless its headline also reports a new strike or new deaths.
 */
const YEARS_LATER = word("(?:\\d+|a|one|two|three|four|five|six|seven|eight|nine|ten) years? (?:after|ago|later|on|of)|yıl (?:sonra|önce)");
const NEW_ACTION = word("kills?|strikes?|air ?strikes?|missiles?|drones?|explosions?|öldü|vur(?:du|uldu)|hava saldırısı");

/** Deaths above which a single story is a mass-casualty event. */
const MASS_CASUALTY = 20;
const DEATH_TOLL = [
  /(?<![\p{L}\p{N}.,])(\d{1,3}(?:[.,]\d{3})*|\d+)\s+(?:\p{L}+\s+){0,2}(?:were\s+|are\s+|have been\s+)?(?:killed|dead)(?![\p{L}])/giu,
  /(?<![\p{L}])kill(?:s|ed|ing)?\s+(?:at least\s+|more than\s+|over\s+|some\s+|up to\s+)?(\d{1,3}(?:[.,]\d{3})*|\d+)(?![\p{N}])/giu,
  /(?<![\p{L}\p{N}.,])(\d{1,3}(?:[.,]\d{3})*|\d+)\s+(?:kişi|sivil|asker)\s+(?:öldü|öldürüldü|hayatını kaybetti)/giu
];

/** A running total ("70,000 killed since…") is background, not this event. */
const MAX_SINGLE_EVENT_TOLL = 2_000;
const CUMULATIVE = word("since|total|toll|so far|overall|(?:in|during) 20\\d\\d|toplam|bu yana|beri");

function deathToll(text: string): number {
  if (CUMULATIVE.test(text)) return 0;
  let highest = 0;
  for (const pattern of DEATH_TOLL) {
    for (const match of text.matchAll(pattern)) {
      const value = Number(match[1].replace(/[.,]/g, ""));
      if (value <= MAX_SINGLE_EVENT_TOLL && value > highest) highest = value;
    }
  }
  return highest;
}

function sentences(text: string): string[] {
  return text.split(/(?<=[.!?…])\s+|\n+/).filter((part) => part.trim().length > 0);
}

/**
 * Severity of a story from its words. `description` supplies the facts a
 * headline leaves out, but the headline decides what the story is about: a
 * headline that only reports a statement is capped at 3, whatever background
 * its description recalls. So is a headline without any armed action in it,
 * unless the text reports a mass-casualty event, and one about something years
 * old. A bulletin or picture story is read by its headline alone.
 */
export function detectSeverity(title: string, description?: string | null): Severity {
  const parts = [title, ...(ROUNDUP.some((form) => form.test(title)) ? [] : sentences(description ?? ""))];
  const anywhere = (test: (part: string) => boolean) => parts.some(test);
  const isAttack = (part: string) => AERIAL_ATTACK.test(part) || ATTACK.test(part) || (WEAPON.test(part) && OCCURRED.test(part));

  let severity: Severity = 1;
  if (anywhere((p) => MOVEMENT.test(p))) severity = 2;
  if (anywhere((p) => ATTACK.test(p) || NUCLEAR.test(p) || WEAPON.test(p) || AERIAL_ATTACK.test(p))) severity = 3;
  if (anywhere((p) => AERIAL_ATTACK.test(p) || (WEAPON.test(p) && OCCURRED.test(p)) || (isAttack(p) && KILLED.test(p)))) severity = 4;
  if (
    severity === 4 &&
    (anywhere((p) => NUCLEAR.test(p) && (AERIAL_ATTACK.test(p) || ATTACK.test(p)) && OCCURRED.test(p) && !STATEMENT.test(p)) ||
      Math.max(...parts.map(deathToll)) >= MASS_CASUALTY)
  ) {
    severity = 5;
  }

  if (severity > EVENT_SEVERITY) {
    if (STATEMENT.test(title) && !OCCURRED.test(title)) return EVENT_SEVERITY;
    if (YEARS_LATER.test(title) && !NEW_ACTION.test(title)) return EVENT_SEVERITY;
    const headlineReportsAction = [ATTACK, AERIAL_ATTACK, WEAPON, NUCLEAR, OCCURRED, KILLED].some((test) => test.test(title));
    if (!headlineReportsAction && Math.max(...parts.map(deathToll)) < MASS_CASUALTY) return EVENT_SEVERITY;
  }
  return severity;
}

/** The event type stored beside the severity. */
export function eventTypeFor(severity: Severity, text: string): "kritik" | "nükleer" | "çatışma" {
  if (severity >= CRITICAL_SEVERITY) return "kritik";
  return NUCLEAR.test(text) && !ATTACK.test(text) ? "nükleer" : "çatışma";
}
