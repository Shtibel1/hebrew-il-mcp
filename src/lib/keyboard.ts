/**
 * Fix text typed with the wrong keyboard layout on the standard Israeli
 * Hebrew layout (SI-1452): "akuo" → "שלום" and "יקךךם" → "hello".
 *
 * Each Hebrew letter, including the final forms ך ם ן ף ץ, sits on its own key,
 * so the conversion is an exact key-for-key mapping, not a guess.
 */

export type KeyboardDirection = "en-to-he" | "he-to-en";

/** Latin key (lower case) → the character the Hebrew layout produces on that key. */
const EN_TO_HE: Readonly<Record<string, string>> = {
  q: "/", w: "'", e: "ק", r: "ר", t: "א", y: "ט", u: "ו", i: "ן", o: "ם", p: "פ",
  a: "ש", s: "ד", d: "ג", f: "כ", g: "ע", h: "י", j: "ח", k: "ל", l: "ך", ";": "ף", "'": ",",
  z: "ז", x: "ס", c: "ב", v: "ה", b: "נ", n: "מ", m: "צ", ",": "ת", ".": "ץ", "/": ".",
  "`": ";",
};

const HE_TO_EN: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(EN_TO_HE).map(([en, he]) => [he, en]),
);

const HEBREW_LETTER = /[\u05D0-\u05EA]/;
const LATIN_LETTER = /[A-Za-z]/;

export interface KeyboardLayoutResult {
  input: string;
  output: string;
  /** Direction actually applied; "none" when auto-detection found no letters to convert. */
  direction: KeyboardDirection | "none";
  /** True when the direction was chosen by auto-detection. */
  detected: boolean;
  hebrewLetters: number;
  latinLetters: number;
  /** Number of characters that changed. */
  changed: number;
}

function countLetters(text: string): { hebrew: number; latin: number } {
  let hebrew = 0;
  let latin = 0;
  for (const ch of text) {
    if (HEBREW_LETTER.test(ch)) hebrew++;
    else if (LATIN_LETTER.test(ch)) latin++;
  }
  return { hebrew, latin };
}

/**
 * Convert one whitespace-free token. Punctuation keys (, . ; ' / `) are letters on the
 * other layout (ת ץ ף …), so they are converted only inside a token that contains a
 * letter of the source script; stand-alone punctuation, digits and emoji are kept.
 */
function convertToken(token: string, direction: KeyboardDirection): string {
  const sourceLetter = direction === "en-to-he" ? LATIN_LETTER : HEBREW_LETTER;
  if (![...token].some((ch) => sourceLetter.test(ch))) return token;
  const table = direction === "en-to-he" ? EN_TO_HE : HE_TO_EN;
  let out = "";
  for (const ch of token) {
    const key = direction === "en-to-he" ? ch.toLowerCase() : ch;
    out += table[key] ?? ch;
  }
  return out;
}

/**
 * Re-type text as if it had been typed on the other layout.
 *
 * - "en-to-he": Latin gibberish typed while the keyboard was on English → Hebrew.
 *   Upper-case letters are treated as lower case (caps lock / phone auto-capitalisation).
 * - "he-to-en": Hebrew gibberish typed while the keyboard was on Hebrew → English (lower case).
 * - "auto" (default): converts from whichever script has more letters. It cannot tell a
 *   real English sentence from garbled Hebrew, so only call it on text you believe is garbled.
 */
export function fixKeyboardLayout(text: string, direction: KeyboardDirection | "auto" = "auto"): KeyboardLayoutResult {
  const { hebrew, latin } = countLetters(text);
  let applied: KeyboardDirection | "none";
  if (direction !== "auto") applied = direction;
  else if (hebrew === 0 && latin === 0) applied = "none";
  else applied = latin >= hebrew ? "en-to-he" : "he-to-en";

  const output = applied === "none" ? text : text.split(/(\s+)/).map((t) => convertToken(t, applied)).join("");
  const a = [...text];
  const b = [...output];
  let changed = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) changed++;

  return {
    input: text,
    output,
    direction: applied,
    detected: direction === "auto",
    hebrewLetters: hebrew,
    latinLetters: latin,
    changed,
  };
}
