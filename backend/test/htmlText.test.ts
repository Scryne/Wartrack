import { describe, expect, it } from "vitest";
import { decodeEntities, dropByline, htmlToText } from "../src/lib/htmlText";
import { dropCommentary } from "../src/lib/languageGuard";
import { decodeFeedBody } from "../src/services/rss.service";

describe("feed markup becomes the text the reader would see", () => {
  it("keeps the words between a bare ampersand and a later semicolon", () => {
    expect(htmlToText("Arts & culture in Haifa; a festival opens")).toBe("Arts & culture in Haifa; a festival opens");
  });

  it("decodes named, decimal, hex and doubly escaped references", () => {
    expect(htmlToText("Iran&rsquo;s &#8220;red line&#x201D; &amp;#039;moved&amp;#039;")).toBe("Iran’s “red line” 'moved'");
  });

  it("does not throw on an impossible code point", () => {
    expect(decodeEntities("a&#1114112;b&#55296;c")).toBe("a b c");
  });

  it("separates blocks and drops scripts, but leaves a comparison alone", () => {
    expect(htmlToText("<p>First</p><p>Second</p><script>evil()</script>")).toBe("First Second");
    expect(htmlToText("range < 300 km and > 100 km")).toBe("range < 300 km and > 100 km");
  });

  it("removes markup that only appears after decoding", () => {
    expect(htmlToText("&lt;b&gt;Beirut&lt;/b&gt; blast")).toBe("Beirut blast");
  });

  it("cuts at a word", () => {
    const text = htmlToText("word ".repeat(200), 50);
    expect(text.length).toBeLessThanOrEqual(50);
    expect(text).toMatch(/word…$/);
  });
});

describe("a reporter's name does not enter the story", () => {
  const title = "Palestinian citizen of Israel dies during police raid in Tayibe";
  it("drops the repeated headline and the byline", () => {
    expect(dropByline(`${title} Nadav Rapaport on Wed, 12/30/2026 - 09:16 A 66-year-old man dies of a heart attack`, title)).toBe("A 66-year-old man dies of a heart attack");
  });
  it("leaves an ordinary description alone", () => {
    const text = "Israel struck Tyre on Wed, officials said, killing three.";
    expect(dropByline(text, title)).toBe(text);
    expect(dropByline("", title)).toBe("");
  });
});

describe("a summary reports and does not interpret", () => {
  it("cuts the model's closing opinion", () => {
    expect(dropCommentary("İran, yedi şart yerine gelene kadar görüşme olmayacağını duyurdu. Bu durum, İran'ın ABD'nin girişimlerine karşı tutumunu gösteriyor.")).toBe(
      "İran, yedi şart yerine gelene kadar görüşme olmayacağını duyurdu."
    );
  });
  it("keeps a second sentence that reports, and a summary that is only the opinion", () => {
    const report = "Hudeyde limanı vuruldu. Bu saldırıda 37 kişi öldü.";
    expect(dropCommentary(report)).toBe(report);
    const only = "Bu durum bölgedeki gerilimi gösteriyor.";
    expect(dropCommentary(only)).toBe(only);
  });
});

describe("feed charset", () => {
  it("reads an ISO-8859-1 feed by its declaration", () => {
    const body = Buffer.from('<?xml version="1.0" encoding="ISO-8859-1"?><t>Côte</t>', "latin1");
    expect(decodeFeedBody(body, "application/xml")).toContain("Côte");
  });
  it("falls back to UTF-8 for an unknown charset", () => {
    expect(decodeFeedBody(Buffer.from("İran"), "text/xml; charset=nonsense")).toBe("İran");
  });
});
