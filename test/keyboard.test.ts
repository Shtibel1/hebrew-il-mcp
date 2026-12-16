import { describe, expect, it } from "vitest";
import { fixKeyboardLayout } from "../src/lib/keyboard.js";

describe("fixKeyboardLayout", () => {
  it.each([
    ["akuo", "שלום"],
    [",usv", "תודה"],
    ["tr.", "ארץ"],
    ["akuo' nv eurv?", "שלום, מה קורה?"],
    ["AKUO", "שלום"],
    ["xpr nxpr 3", "ספר מספר 3"],
  ])("re-types %j as Hebrew", (input, expected) => {
    const r = fixKeyboardLayout(input, "en-to-he");
    expect(r.output).toBe(expected);
    expect(r.direction).toBe("en-to-he");
  });

  it.each([
    ["יקךךם", "hello"],
    ["גםמ,א", "don't"],
    ["יקךךם 'םרךג!", "hello world!"],
  ])("re-types %j as English", (input, expected) => {
    expect(fixKeyboardLayout(input, "he-to-en").output).toBe(expected);
  });

  it("round-trips every key", () => {
    const keys = "qwertyuiopasdfghjkl;'zxcvbnm,./`";
    const he = fixKeyboardLayout(keys, "en-to-he").output;
    expect(fixKeyboardLayout(he, "he-to-en").output).toBe(keys);
  });

  it("auto-detects the majority script", () => {
    expect(fixKeyboardLayout("akuo kfuko").output).toBe("שלום לכולם");
    const r = fixKeyboardLayout("יקךךם");
    expect(r).toMatchObject({ output: "hello", direction: "he-to-en", detected: true, hebrewLetters: 5, latinLetters: 0, changed: 5 });
  });

  it("leaves stand-alone punctuation, digits and whitespace alone", () => {
    expect(fixKeyboardLayout("akuo ... 123\n,usv", "en-to-he").output).toBe("שלום ... 123\nתודה");
  });

  it("keeps letters of the target script untouched", () => {
    expect(fixKeyboardLayout("שלום akuo", "en-to-he").output).toBe("שלום שלום");
  });

  it("does nothing when there are no letters", () => {
    expect(fixKeyboardLayout("123 ...!")).toMatchObject({ output: "123 ...!", direction: "none", changed: 0 });
  });
});
