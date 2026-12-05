/**
 * Hebrew number words ("מספר במילים") and shekel amounts in words ("סכום במילים"),
 * as written on cheques, invoices, receipts and contracts.
 *
 * Grammar follows the Academy of the Hebrew Language's standard forms:
 * - gender agreement for 1–19 (שלוש / שלושה, שתים עשרה / שנים עשר);
 * - the construct forms שני / שתי when 2 stands alone before a noun;
 * - thousands 3–10 in the construct (שלושת אלפים … עשרת אלפים), 11+ with the masculine
 *   absolute form (אחד עשר אלף), and the duals אלפיים / מאתיים;
 * - the conjunction ו attaches only to the last component of the whole number
 *   (אלף מאתיים שלושים וארבע, אלף ומאתיים).
 */

export type HebrewGender = "masculine" | "feminine";

/** Largest integer supported by {@link hebrewNumberWords} (999,999,999,999). */
export const MAX_HEBREW_WORDS_NUMBER = 999_999_999_999;

const UNITS: Record<HebrewGender, readonly string[]> = {
  feminine: ["", "אחת", "שתיים", "שלוש", "ארבע", "חמש", "שש", "שבע", "שמונה", "תשע"],
  masculine: ["", "אחד", "שניים", "שלושה", "ארבעה", "חמישה", "שישה", "שבעה", "שמונה", "תשעה"],
};

const TEN: Record<HebrewGender, string> = { feminine: "עשר", masculine: "עשרה" };

const TEENS: Record<HebrewGender, readonly string[]> = {
  feminine: ["", "אחת עשרה", "שתים עשרה", "שלוש עשרה", "ארבע עשרה", "חמש עשרה", "שש עשרה", "שבע עשרה", "שמונה עשרה", "תשע עשרה"],
  masculine: ["", "אחד עשר", "שנים עשר", "שלושה עשר", "ארבעה עשר", "חמישה עשר", "שישה עשר", "שבעה עשר", "שמונה עשר", "תשעה עשר"],
};

const TENS = ["", "", "עשרים", "שלושים", "ארבעים", "חמישים", "שישים", "שבעים", "שמונים", "תשעים"];

const HUNDREDS = ["", "מאה", "מאתיים", "שלוש מאות", "ארבע מאות", "חמש מאות", "שש מאות", "שבע מאות", "שמונה מאות", "תשע מאות"];

/** 1–10 thousand use dedicated forms; from 11 the multiplier is a masculine number + "אלף". */
const THOUSANDS = ["", "אלף", "אלפיים", "שלושת אלפים", "ארבעת אלפים", "חמשת אלפים", "ששת אלפים", "שבעת אלפים", "שמונת אלפים", "תשעת אלפים", "עשרת אלפים"];

/** Components of 0–999 (without the joining ו), e.g. 121 → ["מאה", "עשרים", "אחת"]. */
function belowThousand(n: number, gender: HebrewGender): string[] {
  const parts: string[] = [];
  const h = Math.floor(n / 100);
  const rest = n % 100;
  if (h) parts.push(HUNDREDS[h]);
  if (rest === 10) parts.push(TEN[gender]);
  else if (rest > 10 && rest < 20) parts.push(TEENS[gender][rest - 10]);
  else {
    const t = Math.floor(rest / 10);
    const u = rest % 10;
    if (t) parts.push(TENS[t]);
    if (u) parts.push(UNITS[gender][u]);
  }
  return parts;
}

/** Joins components with ו before the last one: ["אלף", "מאתיים"] → "אלף ומאתיים". */
function joinComponents(parts: string[]): string {
  if (parts.length <= 1) return parts.join("");
  return `${parts.slice(0, -1).join(" ")} ו${parts[parts.length - 1]}`;
}

function scale(n: number, one: string, two: string): string {
  if (n === 1) return one;
  if (n === 2) return two;
  return `${hebrewNumberWords(n, "masculine")} ${one}`;
}

function components(n: number, gender: HebrewGender): string[] {
  const parts: string[] = [];
  const billions = Math.floor(n / 1e9);
  const millions = Math.floor((n % 1e9) / 1e6);
  const thousands = Math.floor((n % 1e6) / 1e3);
  const rest = n % 1000;
  if (billions) parts.push(scale(billions, "מיליארד", "שני מיליארד"));
  if (millions) parts.push(scale(millions, "מיליון", "שני מיליון"));
  if (thousands) parts.push(thousands <= 10 ? THOUSANDS[thousands] : `${hebrewNumberWords(thousands, "masculine")} אלף`);
  parts.push(...belowThousand(rest, gender));
  return parts;
}

/**
 * Writes a non-negative integer in Hebrew words in the absolute (counting) form.
 * Feminine is the default because it is the form used for bare numbers ("שלוש", "אלף ומאתיים").
 *
 * hebrewNumberWords(1234)               → "אלף מאתיים שלושים וארבע"
 * hebrewNumberWords(21_000, "masculine") → "עשרים ואחד אלף"
 */
export function hebrewNumberWords(n: number, gender: HebrewGender = "feminine"): string {
  if (!Number.isSafeInteger(n) || n < 0) throw new RangeError("Expected a non-negative integer");
  if (n > MAX_HEBREW_WORDS_NUMBER) throw new RangeError(`Numbers up to ${MAX_HEBREW_WORDS_NUMBER.toLocaleString("en-US")} are supported`);
  if (n === 0) return "אפס";
  return joinComponents(components(n, gender));
}

interface Noun {
  singular: string;
  plural: string;
  gender: HebrewGender;
}

const SHEKEL_FULL: Noun = { singular: "שקל חדש", plural: "שקלים חדשים", gender: "masculine" };
const SHEKEL_SHORT: Noun = { singular: "שקל", plural: "שקלים", gender: "masculine" };
const AGORA: Noun = { singular: "אגורה", plural: "אגורות", gender: "feminine" };

/** "שקל חדש אחד", "שני שקלים חדשים", "עשרים ושניים שקלים חדשים", "אלף שקלים חדשים". */
function countNoun(n: number, noun: Noun): string {
  if (n === 1) return `${noun.singular} ${UNITS[noun.gender][1]}`;
  if (n === 2) return `${noun.gender === "masculine" ? "שני" : "שתי"} ${noun.plural}`;
  return `${hebrewNumberWords(n, noun.gender)} ${noun.plural}`;
}

export type ShekelWordsStyle = "full" | "short";

export interface AmountInWordsOptions {
  /** "full" (default) writes שקלים חדשים as on cheques; "short" writes just שקלים. */
  style?: ShekelWordsStyle;
  /** Append "בלבד" ("only"), as customary on cheques to prevent tampering. */
  only?: boolean;
}

export interface AmountInWords {
  amount: number;
  shekels: number;
  agorot: number;
  words: string;
  /** Numeric form as written next to the words, e.g. "1,234.50 ₪". */
  formatted: string;
}

/**
 * Writes a shekel amount in Hebrew words, rounded half-up to whole agorot.
 *
 * shekelAmountInWords(1234.5).words → "אלף מאתיים שלושים וארבעה שקלים חדשים וחמישים אגורות"
 */
export function shekelAmountInWords(amount: number, options: AmountInWordsOptions = {}): AmountInWords {
  if (typeof amount !== "number" || !Number.isFinite(amount) || amount < 0) {
    throw new RangeError("Amount must be a non-negative finite number");
  }
  const totalAgorot = Math.round(amount * 100 + Number.EPSILON * Math.max(1, amount) * 100);
  const shekels = Math.floor(totalAgorot / 100);
  const agorot = totalAgorot % 100;
  if (shekels > MAX_HEBREW_WORDS_NUMBER) throw new RangeError("Amount is too large");
  const noun = options.style === "short" ? SHEKEL_SHORT : SHEKEL_FULL;

  let words: string;
  if (shekels === 0 && agorot === 0) words = `אפס ${noun.plural}`;
  else if (agorot === 0) words = countNoun(shekels, noun);
  else if (shekels === 0) words = countNoun(agorot, AGORA);
  else words = `${countNoun(shekels, noun)} ו${countNoun(agorot, AGORA)}`;
  if (options.only) words += " בלבד";

  const formatted = `${(totalAgorot / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₪`;
  return { amount: totalAgorot / 100, shekels, agorot, words, formatted };
}
