/** Turning feed markup into plain text. */

const NAMED: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
  lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", sbquo: "‚", bdquo: "„",
  ndash: "–", mdash: "—", hellip: "…", bull: "•", middot: "·", laquo: "«", raquo: "»",
  eacute: "é", egrave: "è", ecirc: "ê", aacute: "á", agrave: "à", acirc: "â", iacute: "í",
  oacute: "ó", ocirc: "ô", ouml: "ö", uuml: "ü", uacute: "ú", ntilde: "ñ", ccedil: "ç",
  euro: "€", pound: "£", copy: "©", reg: "®", trade: "™", deg: "°"
};

/**
 * Decode character references. An unknown name is left as written: a bare "&"
 * in "Arts & culture; more" used to swallow everything up to the next ";".
 */
export function decodeEntities(text: string): string {
  return text.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|([a-z][a-z\d]{1,30}));/gi, (match, dec?: string, hex?: string, name?: string) => {
    if (name) return NAMED[name] ?? NAMED[name.toLowerCase()] ?? match;
    const code = dec ? Number.parseInt(dec, 10) : Number.parseInt(hex ?? "", 16);
    if (!Number.isInteger(code) || code < 32 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) return " ";
    return String.fromCodePoint(code);
  });
}

/** Tags out, references decoded, whitespace collapsed, cut at a word. */
export function htmlToText(html: string, maxLength = 500): string {
  const withoutTags = html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, " ").replace(/<\/?[a-z!][^>]*>/gi, " ");
  // Feeds escape twice ("&amp;#039;"); the second pass also removes markup the
  // first one revealed.
  const decoded = decodeEntities(decodeEntities(withoutTags)).replace(/<\/?[a-z!][^>]*>/gi, " ");
  const text = decoded.replace(/\s+/g, " ").trim();
  if (text.length <= maxLength) return text;
  const cut = text.slice(0, maxLength - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > maxLength * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}
