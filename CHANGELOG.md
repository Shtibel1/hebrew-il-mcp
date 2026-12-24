# Changelog

## 0.10.0 — 2026-12-24

- `validate_israeli_bank_account` tool: validates Israeli domestic bank accounts (bank code, branch, account number) against the official MASAV (מס"ב, May 2025) check-digit specification for all 24 participants — Leumi (10/34, including the updated account-type & conditional 110 rule), Hapoalim (12), Discount (11/17), Mizrahi Tefahot (20, with the 401–799 vs 800–999 branch rule), FIBI (31/52, with Otsar Ha-Hayal fallback on 31), Otsar Ha-Hayal (14), Massad (46), Yahav (04), Postal Bank (09), One Zero (18), Bank Esh (03), Citibank (22), HSBC (23), Bank of Jerusalem (54), SBI (39), Igud (13), and PSPs (Isracard 01, Ofek 15, Neema 21, Grow 35, Global Remit 47, Rewire 58, GMT 69, 019 79). Returns the computed Israeli IBAN when valid.
- Expanded `ISRAELI_BANKS` (and `hebrew-il://banks`) with newer Bank of Israel licensed banks (Bank Esh 03, One Zero 18, Citibank 22, HSBC 23, SBI 39, Union Bank 13, Arab Israel 34).
- Library exports `validateIsraeliBankAccount()` and `MASAV_PARTICIPANTS`.

## 0.9.0 — 2026-12-16

- `fix_keyboard_layout` tool (ג'יבריש): re-types text typed with the wrong layout on the standard Israeli Hebrew keyboard (SI-1452) — `akuo' nv eurv?` → `שלום, מה קורה?`, `יקךךם` → `hello`. Exact key-for-key mapping including final letters; the keys that are punctuation on one layout and letters on the other (`,` → ת, `.` → ץ, `;` → ף) are converted only inside a word, so stand-alone punctuation, digits and whitespace survive. `auto` picks the majority script; caps-locked input is handled.
- Library export `fixKeyboardLayout()`.

## 0.8.0 — 2026-12-05

- `hebrew_number_words` tool: writes integers up to 999,999,999,999 in Hebrew words with gender agreement (שלוש / שלושה, שתים עשרה / שנים עשר), the dual and construct forms (מאתיים, אלפיים, שלושת אלפים, שני מיליון) and ו on the last component only (`אלף מאתיים שלושים וארבע`, `אלף ומאתיים`).
- `hebrew_amount_in_words` tool (סכום במילים): shekel amounts as written on cheques, invoices and contracts, rounded half-up to agorot — `שקל חדש אחד`, `שני שקלים חדשים`, `שתי אגורות`, `אלף מאתיים שלושים וארבעה שקלים חדשים וחמישים אגורות`; `style: "short"` (שקלים) and `only` (append בלבד).
- Library exports `hebrewNumberWords()`, `shekelAmountInWords()` and `MAX_HEBREW_WORDS_NUMBER`.

## 0.7.0 — 2026-11-20

- MCP resources: `hebrew-il://today`, `hebrew-il://vat-rates`, `hebrew-il://banks`, `hebrew-il://localities` and the `hebrew-il://holidays/{year}` template (this year and next listed, `year` completion, validated 1900–2100).
- `israelDate()` returns the calendar date in Israel (Asia/Jerusalem). `calculate_israeli_vat` without a `date` now uses it instead of the UTC date, which was a day behind between midnight and 02:00/03:00 Israel time.
- `createServer({ now })` accepts an injectable clock.
- The version now comes from a single `src/version.ts` (MCP handshake and `GET /healthz`), with a test that keeps it in sync with `package.json`.

## 0.6.0 — 2026-11-12

- Stateless Streamable HTTP transport (`--http`, `--port`, `--host`, `--allowed-origin`) with `GET /healthz`, origin guard and 1 MB body cap.

## 0.5.0 — 2026-11-07

- `normalize_israeli_postal_code`, `lookup_israeli_city` and `israeli_city_from_postal` tools.

## 0.4.0 — 2026-11-06

- `israeli_business_day`, `next_israeli_business_day` and `israeli_holidays` (bank-holiday calendar).

## 0.3.0 — 2026-11-05

- `normalize_israeli_plate` tool for 7- and 8-digit licence plates.

## 0.2.0 — 2026-11-02

- `israeli_iban` tool: validate and build Israeli IBANs.

## 0.1.0 — 2026-11-01

- Initial release: Israeli ID / company number, phone, date-aware VAT, Hebrew date, numerals and niqqud tools.
