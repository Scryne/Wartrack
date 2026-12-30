import { describe, expect, it } from "vitest";
import { decodeEntities, htmlToText } from "../src/lib/htmlText";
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

describe("feed charset", () => {
  it("reads an ISO-8859-1 feed by its declaration", () => {
    const body = Buffer.from('<?xml version="1.0" encoding="ISO-8859-1"?><t>Côte</t>', "latin1");
    expect(decodeFeedBody(body, "application/xml")).toContain("Côte");
  });
  it("falls back to UTF-8 for an unknown charset", () => {
    expect(decodeFeedBody(Buffer.from("İran"), "text/xml; charset=nonsense")).toBe("İran");
  });
});
