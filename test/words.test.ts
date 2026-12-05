import { describe, expect, it } from "vitest";
import { hebrewNumberWords, MAX_HEBREW_WORDS_NUMBER, shekelAmountInWords } from "../src/lib/words.js";

describe("hebrewNumberWords", () => {
  it.each([
    [0, "אפס", "אפס"],
    [1, "אחת", "אחד"],
    [2, "שתיים", "שניים"],
    [8, "שמונה", "שמונה"],
    [10, "עשר", "עשרה"],
    [11, "אחת עשרה", "אחד עשר"],
    [12, "שתים עשרה", "שנים עשר"],
    [15, "חמש עשרה", "חמישה עשר"],
    [21, "עשרים ואחת", "עשרים ואחד"],
    [99, "תשעים ותשע", "תשעים ותשעה"],
  ])("writes %i with gender agreement", (n, feminine, masculine) => {
    expect(hebrewNumberWords(n)).toBe(feminine);
    expect(hebrewNumberWords(n, "masculine")).toBe(masculine);
  });

  it.each([
    [100, "מאה"],
    [101, "מאה ואחת"],
    [113, "מאה ושלוש עשרה"],
    [120, "מאה ועשרים"],
    [121, "מאה עשרים ואחת"],
    [200, "מאתיים"],
    [999, "תשע מאות תשעים ותשע"],
  ])("places ו on the last component of %i", (n, words) => {
    expect(hebrewNumberWords(n)).toBe(words);
  });

  it.each([
    [1000, "אלף"],
    [1001, "אלף ואחת"],
    [1020, "אלף ועשרים"],
    [1021, "אלף עשרים ואחת"],
    [1200, "אלף ומאתיים"],
    [1234, "אלף מאתיים שלושים וארבע"],
    [2000, "אלפיים"],
    [2005, "אלפיים וחמש"],
    [3000, "שלושת אלפים"],
    [8000, "שמונת אלפים"],
    [10000, "עשרת אלפים"],
    [11000, "אחד עשר אלף"],
    [21500, "עשרים ואחד אלף וחמש מאות"],
    [125000, "מאה עשרים וחמישה אלף"],
  ])("writes thousands: %i", (n, words) => {
    expect(hebrewNumberWords(n)).toBe(words);
  });

  it.each([
    [1_000_000, "מיליון"],
    [1_000_001, "מיליון ואחת"],
    [2_000_000, "שני מיליון"],
    [3_020_000, "שלושה מיליון ועשרים אלף"],
    [1_000_000_000, "מיליארד"],
    [2_500_000_000, "שני מיליארד וחמש מאות מיליון"],
  ])("writes millions and billions: %i", (n, words) => {
    expect(hebrewNumberWords(n)).toBe(words);
  });

  it("supports the maximum and rejects invalid input", () => {
    expect(hebrewNumberWords(MAX_HEBREW_WORDS_NUMBER, "masculine")).toBe(
      "תשע מאות תשעים ותשעה מיליארד תשע מאות תשעים ותשעה מיליון תשע מאות תשעים ותשעה אלף תשע מאות תשעים ותשעה",
    );
    expect(() => hebrewNumberWords(MAX_HEBREW_WORDS_NUMBER + 1)).toThrow(RangeError);
    expect(() => hebrewNumberWords(-1)).toThrow(RangeError);
    expect(() => hebrewNumberWords(1.5)).toThrow(RangeError);
    expect(() => hebrewNumberWords(Number.NaN)).toThrow(RangeError);
  });
});

describe("shekelAmountInWords", () => {
  it.each([
    [0, "אפס שקלים חדשים"],
    [1, "שקל חדש אחד"],
    [2, "שני שקלים חדשים"],
    [12, "שנים עשר שקלים חדשים"],
    [22, "עשרים ושניים שקלים חדשים"],
    [3000, "שלושת אלפים שקלים חדשים"],
    [0.01, "אגורה אחת"],
    [0.02, "שתי אגורות"],
    [0.12, "שתים עשרה אגורות"],
    [1.01, "שקל חדש אחד ואגורה אחת"],
    [1234.5, "אלף מאתיים שלושים וארבעה שקלים חדשים וחמישים אגורות"],
    [19.99, "תשעה עשר שקלים חדשים ותשעים ותשע אגורות"],
  ])("writes %d ₪", (amount, words) => {
    expect(shekelAmountInWords(amount).words).toBe(words);
  });

  it("rounds half-up to agorot despite binary floating point", () => {
    expect(shekelAmountInWords(1.005)).toMatchObject({ shekels: 1, agorot: 1, amount: 1.01 });
    expect(shekelAmountInWords(0.1 + 0.2)).toMatchObject({ shekels: 0, agorot: 30, words: "שלושים אגורות" });
    expect(shekelAmountInWords(9.999)).toMatchObject({ shekels: 10, agorot: 0, words: "עשרה שקלים חדשים" });
  });

  it("supports the short style, 'בלבד' and a formatted figure", () => {
    const res = shekelAmountInWords(1234.5, { style: "short", only: true });
    expect(res.words).toBe("אלף מאתיים שלושים וארבעה שקלים וחמישים אגורות בלבד");
    expect(res.formatted).toBe("1,234.50 ₪");
    expect(shekelAmountInWords(1, { style: "short" }).words).toBe("שקל אחד");
  });

  it("rejects negative, non-finite and too-large amounts", () => {
    expect(() => shekelAmountInWords(-1)).toThrow(RangeError);
    expect(() => shekelAmountInWords(Number.POSITIVE_INFINITY)).toThrow(RangeError);
    expect(() => shekelAmountInWords(1e12)).toThrow(RangeError);
  });
});
