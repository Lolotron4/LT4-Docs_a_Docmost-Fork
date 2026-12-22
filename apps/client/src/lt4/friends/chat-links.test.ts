import { describe, expect, it } from "vitest";
import { pageIdFromPath, parseYoutube, splitChatText } from "./chat-links";

const ORIGIN = "https://docs.example.de";

describe("splitChatText", () => {
  it("erkennt externe Links und lässt den Rest als Text", () => {
    expect(splitChatText("Schau https://example.org/a?b=1. Ok?", ORIGIN)).toEqual([
      { kind: "text", text: "Schau " },
      { kind: "external", text: "https://example.org/a?b=1", url: "https://example.org/a?b=1" },
      { kind: "text", text: ". Ok?" },
    ]);
  });

  it("macht aus www. und Adressen mit Pfad Links, aber nicht aus Dateinamen", () => {
    expect(splitChatText("www.example.org", ORIGIN)[0]).toMatchObject({
      kind: "external",
      url: "https://www.example.org/",
    });
    expect(splitChatText("youtu.be/dQw4w9WgXcQ", ORIGIN)[0].kind).toBe("external");
    for (const s of ["öffne main.py und readme.md", "schreib an a@example.org", "z.B. so"]) {
      expect(splitChatText(s, ORIGIN)).toEqual([{ kind: "text", text: s }]);
    }
  });

  it("verlinkt keine gefährlichen Protokolle", () => {
    for (const s of ["javascript:alert(1)", "data:text/html,x", "ftp://example.org/x"]) {
      expect(splitChatText(s, ORIGIN).some((p) => p.kind === "external")).toBe(false);
    }
  });

  it("unterscheidet interne Seiten, andere interne Adressen und ähnliche fremde Hosts", () => {
    expect(splitChatText(`${ORIGIN}/s/mathe/p/bruche-AbC123xyz0#teil`, ORIGIN)).toEqual([
      {
        kind: "page",
        text: `${ORIGIN}/s/mathe/p/bruche-AbC123xyz0#teil`,
        pageId: "AbC123xyz0",
        hash: "#teil",
      },
    ]);
    expect(splitChatText(`${ORIGIN}/tasks?x=1`, ORIGIN)[0]).toMatchObject({
      kind: "internal",
      path: "/tasks?x=1",
    });
    expect(splitChatText(`${ORIGIN}.evil.com/p/x-abc`, ORIGIN)[0].kind).toBe("external");
    expect(splitChatText("https://docs.example.de@evil.com/", ORIGIN)[0].kind).not.toBe("internal");
  });
});

describe("pageIdFromPath", () => {
  it("nimmt nur Seitenadressen", () => {
    expect(pageIdFromPath("/p/titel-AbC123xyz0")).toBe("AbC123xyz0");
    expect(pageIdFromPath("/share/x/p/titel-AbC123xyz0")).toBeNull();
    expect(pageIdFromPath("/s/mathe")).toBeNull();
  });
});

describe("parseYoutube", () => {
  it("versteht die üblichen Adressformen", () => {
    const id = "dQw4w9WgXcQ";
    expect(parseYoutube(`https://www.youtube.com/watch?v=${id}&t=1m30s`)).toEqual({ id, start: 90 });
    expect(parseYoutube(`https://youtu.be/${id}?t=42`)).toEqual({ id, start: 42 });
    expect(parseYoutube(`https://m.youtube.com/shorts/${id}`)).toEqual({ id, start: 0 });
    expect(parseYoutube(`https://music.youtube.com/watch?v=${id}`)).toEqual({ id, start: 0 });
  });
  it("lehnt anderes ab", () => {
    expect(parseYoutube("https://www.youtube.com/@kanal")).toBeNull();
    expect(parseYoutube("https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ")).toBeNull();
    expect(parseYoutube("https://www.youtube.com/watch?v=kurz")).toBeNull();
  });
});
