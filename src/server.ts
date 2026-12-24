import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { validateIsraeliId } from "./lib/id.js";
import { normalizeIsraeliPhone } from "./lib/phone.js";
import { calculateVat, vatRateOn } from "./lib/vat.js";
import { buildIsraeliIban, validateIsraeliIban } from "./lib/iban.js";
import { validateIsraeliBankAccount } from "./lib/bank-account.js";
import { normalizeIsraeliPlate } from "./lib/plate.js";
import { gematria, stripNiqqud, toHebrewDate, toHebrewNumeral } from "./lib/hebrew.js";
import { israeliBusinessDay, israeliHolidaysInYear, nextIsraeliBusinessDay } from "./lib/holidays.js";
import { cityFromIsraeliPostalCode, lookupIsraeliCity, normalizeIsraeliPostalCode } from "./lib/postal.js";
import { israelDate } from "./lib/time.js";
import { fixKeyboardLayout } from "./lib/keyboard.js";
import { hebrewNumberWords, MAX_HEBREW_WORDS_NUMBER, shekelAmountInWords } from "./lib/words.js";
import { registerResources } from "./resources.js";
import { VERSION } from "./version.js";

const json = (value: unknown) => ({
  content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }],
  structuredContent: value as Record<string, unknown>,
});

const fail = (err: unknown) => ({
  isError: true,
  content: [{ type: "text" as const, text: err instanceof Error ? err.message : String(err) }],
});

function safe<A>(fn: (args: A) => unknown) {
  return async (args: A) => {
    try {
      return json(fn(args));
    } catch (err) {
      return fail(err);
    }
  };
}

export const SERVER_VERSION = VERSION;

export interface CreateServerOptions {
  /** Clock used for "today" (VAT default date, hebrew-il://today). Injectable for tests. */
  now?: () => Date;
}

export function createServer(options: CreateServerOptions = {}): McpServer {
  const now = options.now ?? (() => new Date());
  const server = new McpServer({ name: "hebrew-il-mcp", version: SERVER_VERSION });

  server.registerTool(
    "validate_israeli_id",
    {
      title: "Validate Israeli ID / company number",
      description:
        "Validate an Israeli Teudat Zehut, company (ח.פ), amuta or Osek Murshe number using the official check digit. Returns the zero-padded number and the detected entity kind.",
      inputSchema: {
        number: z.string().describe("The number as written, e.g. '12345678-2' or '515555555'"),
        expect: z.enum(["person", "corporate", "any"]).default("any"),
      },
    },
    safe(({ number, expect }: { number: string; expect: "person" | "corporate" | "any" }) =>
      validateIsraeliId(number, expect),
    ),
  );

  server.registerTool(
    "normalize_israeli_phone",
    {
      title: "Normalize Israeli phone number",
      description:
        "Parse an Israeli phone number in any common format and return E.164 (+972...), a national display format and the line type (mobile, landline, VoIP, toll-free).",
      inputSchema: { phone: z.string() },
    },
    safe(({ phone }: { phone: string }) => normalizeIsraeliPhone(phone)),
  );

  server.registerTool(
    "calculate_israeli_vat",
    {
      title: "Calculate Israeli VAT (מע\"מ)",
      description:
        "Add VAT to a net amount or split a VAT-inclusive amount, using the Israeli VAT rate that was in force on the given date (defaults to today in Israel).",
      inputSchema: {
        amount: z.number().nonnegative(),
        includesVat: z.boolean().describe("true if the amount already includes VAT"),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe("Transaction date, YYYY-MM-DD"),
      },
    },
    safe(({ amount, includesVat, date }: { amount: number; includesVat: boolean; date?: string }) => {
      // Default to today's date in Israel, not UTC (which lags by 2–3 hours after midnight).
      const rateDate = date ?? israelDate(now());
      return { ...calculateVat(amount, includesVat, rateDate), currency: "ILS", rateDate };
    }),
  );

  server.registerTool(
    "israeli_vat_rate",
    {
      title: "Israeli VAT rate on a date",
      description: "Return the standard Israeli VAT rate in force on a date (YYYY-MM-DD).",
      inputSchema: { date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) },
    },
    safe(({ date }: { date: string }) => ({ date, rate: vatRateOn(date) })),
  );

  server.registerTool(
    "hebrew_date",
    {
      title: "Gregorian to Hebrew date",
      description: "Convert a Gregorian date (YYYY-MM-DD) to the Hebrew calendar, including the traditional letter form (e.g. כ״א בחשוון תשפ״ז).",
      inputSchema: { date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) },
    },
    safe(({ date }: { date: string }) => toHebrewDate(date)),
  );

  server.registerTool(
    "hebrew_text_tools",
    {
      title: "Hebrew text utilities",
      description: "Strip niqqud and cantillation from Hebrew text and compute its standard gematria value.",
      inputSchema: { text: z.string() },
    },
    safe(({ text }: { text: string }) => {
      const plain = stripNiqqud(text);
      return { plain, gematria: gematria(plain) };
    }),
  );

  server.registerTool(
    "hebrew_numeral",
    {
      title: "Number to Hebrew numeral",
      description: "Write a positive integer as a Hebrew numeral (e.g. 15 -> ט״ו, 5787 -> תשפ״ז).",
      inputSchema: { number: z.number().int().positive(), keepThousands: z.boolean().default(false) },
    },
    safe(({ number, keepThousands }: { number: number; keepThousands: boolean }) => ({
      number,
      hebrew: toHebrewNumeral(number, { keepThousands }),
    })),
  );

  server.registerTool(
    "israeli_iban",
    {
      title: "Validate or build an Israeli IBAN",
      description:
        "Validate an Israeli IBAN (MOD 97 check digits) and split it into bank, branch and account, or build the IBAN from domestic bank details (bank code, branch, account number). Pass either iban or bank+branch+account.",
      inputSchema: {
        iban: z.string().optional().describe("IBAN to validate, e.g. 'IL62 0108 0000 0009 9999 999'"),
        bank: z.string().optional().describe("Bank code, e.g. '12' for Hapoalim"),
        branch: z.string().optional().describe("Branch number"),
        account: z.string().optional().describe("Account number"),
      },
    },
    safe(({ iban, bank, branch, account }: { iban?: string; bank?: string; branch?: string; account?: string }) => {
      if (iban) return validateIsraeliIban(iban);
      if (bank && branch && account) return validateIsraeliIban(buildIsraeliIban(bank, branch, account));
      throw new Error("Provide either iban, or bank, branch and account");
    }),
  );

  server.registerTool(
    "normalize_israeli_plate",
    {
      title: "Normalize Israeli vehicle plate",
      description:
        "Validate and format an Israeli civilian licence plate: 7 digits (NN-NNN-NN, pre-2017) or 8 digits (NNN-NN-NNN). Ignores spaces, dashes and an IL prefix.",
      inputSchema: { plate: z.string().describe("Plate as written, e.g. '123-45-678'") },
    },
    safe(({ plate }: { plate: string }) => normalizeIsraeliPlate(plate)),
  );


  server.registerTool(
    "israeli_business_day",
    {
      title: "Israeli bank business day",
      description:
        "Check whether a Gregorian date (YYYY-MM-DD) is an Israeli bank/clearing business day. Saturdays and full-closure Jewish holidays (Rosh Hashanah, Yom Kippur, Sukkot, Shemini Atzeret, Pesach, Shavuot) plus Independence Day (with civil postponement rules) are non-business days. Friday is still a business day.",
      inputSchema: { date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe("Gregorian date, YYYY-MM-DD") },
    },
    safe(({ date }: { date: string }) => israeliBusinessDay(date)),
  );

  server.registerTool(
    "next_israeli_business_day",
    {
      title: "Next Israeli bank business day",
      description:
        "Return the first Israeli bank/clearing business day strictly after the given Gregorian date (YYYY-MM-DD), skipping Saturdays and bank holidays.",
      inputSchema: { date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) },
    },
    safe(({ date }: { date: string }) => nextIsraeliBusinessDay(date)),
  );

  server.registerTool(
    "israeli_holidays",
    {
      title: "Israeli bank holidays in a year",
      description:
        "List Israeli bank full-closure holidays (Jewish holidays and Independence Day, excluding weekly Shabbat) whose Gregorian date falls in the given year.",
      inputSchema: { year: z.number().int().min(1900).max(2100) },
    },
    safe(({ year }: { year: number }) => ({ year, holidays: israeliHolidaysInYear(year) })),
  );

  server.registerTool(
    "normalize_israeli_postal_code",
    {
      title: "Normalize Israeli postal code",
      description:
        "Validate and format an Israeli 7-digit postal code (מיקוד, post-2013). Accepts digits with optional spaces/dashes; returns digits and XX-XXX-XX formatting.",
      inputSchema: { postalCode: z.string().describe("Postal code as written, e.g. '12-345-67' or '1234567'") },
    },
    safe(({ postalCode }: { postalCode: string }) => normalizeIsraeliPostalCode(postalCode)),
  );

  server.registerTool(
    "lookup_israeli_city",
    {
      title: "Lookup Israeli city / locality",
      description:
        "Normalize a Hebrew or English city/town name against a curated table of major Israeli localities. Returns canonical Hebrew and English names plus representative postal codes and prefixes. Alias-aware (e.g. 'Tel Aviv', 'תל-אביב', 'Modiin').",
      inputSchema: { query: z.string().describe("City name in Hebrew or English") },
    },
    safe(({ query }: { query: string }) => lookupIsraeliCity(query)),
  );

  server.registerTool(
    "israeli_city_from_postal",
    {
      title: "City from Israeli postal code",
      description:
        "Map a valid 7-digit Israeli postal code to the best-matching curated locality via longest-prefix match. Honest approximation of major cities/towns — not a full Israel Post address dump.",
      inputSchema: { postalCode: z.string().describe("7-digit mikud, with or without separators") },
    },
    safe(({ postalCode }: { postalCode: string }) => cityFromIsraeliPostalCode(postalCode)),
  );

  server.registerTool(
    "hebrew_number_words",
    {
      title: "Number in Hebrew words",
      description:
        "Write a non-negative integer (up to 999,999,999,999) in Hebrew words with correct gender agreement and placement of ו, e.g. 1234 → 'אלף מאתיים שלושים וארבע'. Use gender 'masculine' when counting a masculine noun (ספרים, ימים) and 'feminine' (default) for bare numbers or feminine nouns.",
      inputSchema: {
        number: z.number().int().min(0).max(MAX_HEBREW_WORDS_NUMBER),
        gender: z.enum(["feminine", "masculine"]).default("feminine"),
      },
    },
    safe(({ number, gender }: { number: number; gender: "feminine" | "masculine" }) => ({
      number,
      gender,
      words: hebrewNumberWords(number, gender),
    })),
  );

  server.registerTool(
    "hebrew_amount_in_words",
    {
      title: "Shekel amount in Hebrew words (סכום במילים)",
      description:
        "Write a shekel amount in Hebrew words as required on cheques, invoices, receipts and contracts, rounded to agorot: 1234.5 → 'אלף מאתיים שלושים וארבעה שקלים חדשים וחמישים אגורות'. Handles שקל חדש אחד / שני שקלים / שתי אגורות correctly.",
      inputSchema: {
        amount: z.number().min(0).describe("Amount in ILS, e.g. 1234.5"),
        style: z.enum(["full", "short"]).default("full").describe("'full' = שקלים חדשים (cheques), 'short' = שקלים"),
        only: z.boolean().default(false).describe("Append 'בלבד' as customary on cheques"),
      },
    },
    safe(({ amount, style, only }: { amount: number; style: "full" | "short"; only: boolean }) => ({
      ...shekelAmountInWords(amount, { style, only }),
      currency: "ILS",
    })),
  );

  server.registerTool(
    "fix_keyboard_layout",
    {
      title: "Fix wrong keyboard layout (ג'יבריש)",
      description:
        "Re-type text that was typed with the wrong keyboard layout on the standard Israeli Hebrew keyboard: 'akuo' → 'שלום', 'יקךךם' → 'hello'. Exact key-for-key mapping, including final letters and the keys that are punctuation on one layout and letters on the other (, → ת, . → ץ, ; → ף). 'auto' converts from the script with more letters; it cannot tell real English from garbled Hebrew, so call it only on text that looks garbled.",
      inputSchema: {
        text: z.string().max(10000).describe("The garbled text, e.g. 'akuo' nv eurv?'"),
        direction: z
          .enum(["auto", "en-to-he", "he-to-en"])
          .default("auto")
          .describe("'en-to-he' = typed Hebrew while on English, 'he-to-en' = typed English while on Hebrew"),
      },
    },
    safe(({ text, direction }: { text: string; direction: "auto" | "en-to-he" | "he-to-en" }) =>
      fixKeyboardLayout(text, direction),
    ),
  );

  server.registerTool(
    "validate_israeli_bank_account",
    {
      title: "Validate Israeli bank account (MASAV check digit)",
      description:
        "Validate an Israeli domestic bank account (bank code, branch, account number) using the official MASAV (May 2025) per-bank check-digit algorithms. Covers all 24 MASAV participants: Leumi (10/34), Hapoalim (12), Discount (11/17), Mizrahi Tefahot (20, with 401–799 vs 800–999 branch rule), FIBI (31/52), Otsar Ha-Hayal (14), Massad (46), Yahav (04), Postal Bank (09), One Zero (18), Bank Esh (03), Citibank (22), HSBC (23), Bank of Jerusalem (54), SBI (39), Igud (13), and PSPs (Isracard 01, Ofek 15, Neema 21, Grow 35, Global Remit 47, Rewire 58, GMT 69, 019 79). Returns the computed Israeli IBAN when valid.",
      inputSchema: {
        bankCode: z.string().describe("2-digit Bank of Israel / MASAV participant code, e.g. '12' (Hapoalim), '10' (Leumi), '18' (One Zero)"),
        branch: z.string().describe("1–3 digit branch number, e.g. '571'"),
        account: z.string().describe("Domestic account number (separators stripped), e.g. '04111-6' or '041116'"),
      },
    },
    safe(({ bankCode, branch, account }: { bankCode: string; branch: string; account: string }) =>
      validateIsraeliBankAccount(bankCode, branch, account),
    ),
  );

  registerResources(server, now);

  return server;
}
