import { buildIsraeliIban, ISRAELI_BANKS } from "./iban.js";

/**
 * Israeli domestic bank account check-digit validation per the official
 * MASAV (מס"ב — Israel Automated Clearing House) specification (May 2025).
 *
 * Covers all 24 MASAV participants: traditional retail banks, digital banks
 * (One Zero, Bank Esh), foreign branches (Citibank, HSBC, SBI), and licensed
 * payment service providers (Isracard, Ofek, Neema, Grow, Global Remit,
 * Rewire, GMT, 019).
 */

export type ChecksumRule =
  | "leumi-account-types"
  | "mod11-branch-account"
  | "mod11-account"
  | "igud-mod100"
  | "fibi-multistep"
  | "postal-mod10"
  | "citibank-mod11"
  | "hsbc-branch-pattern"
  | "mod97-98"
  | "global-remit-mod11"
  | "neema-mod11"
  | "rewire-mod11"
  | "isracard-mod11"
  | "no-checksum-rule"
  | "unsupported-bank";

export interface BankAccountValidation {
  bankCode: string;
  bankName?: string;
  branch: string;
  account: string;
  valid: boolean;
  /** True when a bank-specific check-digit algorithm verified the account; false when the bank has no check-digit rule or is unknown. */
  checksumVerified: boolean;
  rule: ChecksumRule;
  /** Computed Israeli IBAN when valid. */
  iban?: string;
  formattedIban?: string;
  reason?: string;
}

/** Additional MASAV payment service providers beyond retail banks in ISRAELI_BANKS. */
export const MASAV_PARTICIPANTS: Readonly<Record<string, string>> = {
  ...ISRAELI_BANKS,
  "01": "Isracard",
  "15": "Ofek Credit Union",
  "21": "Neema Shefa Israel",
  "35": "Grow",
  "47": "Global Remit",
  "58": "Rewire",
  "69": "GMT",
  "79": "019 Payment Services",
};

const OTSAR_REM_0_2_BRANCHES = new Set([347, 365, 384, 385]);
const OTSAR_REM_0_2_4_BRANCHES = new Set([361, 362, 363]);
const MASSAD_REM_0_2_BRANCHES = new Set([
  154, 166, 178, 181, 183, 191, 192,
  503, 505, 507, 515, 516, 527, 539,
]);

function digitsOf(str: string, length: number): number[] {
  const padded = str.padStart(length, "0");
  const out: number[] = [];
  for (let i = 0; i < padded.length; i++) {
    out.push(padded.charCodeAt(i) - 48);
  }
  return out;
}

function dot(digits: readonly number[], weights: readonly number[]): number {
  let sum = 0;
  for (let i = 0; i < weights.length; i++) {
    sum += digits[i] * weights[i];
  }
  return sum;
}

function stripSeparators(value: string): string {
  return value.replace(/[\s\-./]/g, "");
}

function checkOtsarHaHayal(branchNum: number, branch3: string, account6: string): boolean {
  const d = [...digitsOf(branch3, 3), ...digitsOf(account6, 6)];
  const rem = dot(d, [9, 8, 7, 6, 5, 4, 3, 2, 1]) % 11;
  if (OTSAR_REM_0_2_4_BRANCHES.has(branchNum)) return rem === 0 || rem === 2 || rem === 4;
  if (OTSAR_REM_0_2_BRANCHES.has(branchNum)) return rem === 0 || rem === 2;
  return rem === 0;
}

function checkMod97(prefix: string, accountBody: string, checkDigits: string): boolean {
  const combined = BigInt(prefix + accountBody);
  const expected = 98 - Number(combined % 97n);
  return expected === Number(checkDigits);
}

/**
 * Validate an Israeli domestic bank account (bank code, branch, account number)
 * against the official MASAV (May 2025) check-digit rules.
 */
export function validateIsraeliBankAccount(
  bankCodeInput: string | number,
  branchInput: string | number,
  accountInput: string | number,
): BankAccountValidation {
  const rawBank = stripSeparators(String(bankCodeInput));
  const rawBranch = stripSeparators(String(branchInput));
  const rawAccount = stripSeparators(String(accountInput));

  const fail = (
    reason: string,
    rule: ChecksumRule = "unsupported-bank",
    bankCode = rawBank,
    branch = rawBranch,
    account = rawAccount,
  ): BankAccountValidation => ({
    bankCode,
    bankName: MASAV_PARTICIPANTS[bankCode],
    branch,
    account,
    valid: false,
    checksumVerified: false,
    rule,
    reason,
  });

  if (!/^\d{1,3}$/.test(rawBank)) {
    return fail("Bank code must be 1–3 digits");
  }
  const bankNum = Number(rawBank);
  if (bankNum < 1 || bankNum > 99) {
    return fail("Bank code must be between 01 and 99");
  }
  const bankCode = String(bankNum).padStart(2, "0");
  const bankName = MASAV_PARTICIPANTS[bankCode];

  if (!/^\d{1,3}$/.test(rawBranch)) {
    return fail("Branch number must be 1–3 digits", "unsupported-bank", bankCode);
  }
  const branchNum = Number(rawBranch);
  const branch3 = String(branchNum).padStart(3, "0");

  if (!/^\d{1,13}$/.test(rawAccount)) {
    return fail("Account number must be 1–13 digits", "unsupported-bank", bankCode, branch3);
  }
  // Normalize leading zeros only when checking effective length; preserve raw digits when needed.
  const trimmedAccount = rawAccount.replace(/^0+/, "") || "0";

  const pass = (rule: ChecksumRule, checksumVerified = true): BankAccountValidation => {
    const iban = buildIsraeliIban(bankCode, branch3, rawAccount);
    return {
      bankCode,
      bankName,
      branch: branch3,
      account: rawAccount,
      valid: true,
      checksumVerified,
      rule,
      iban,
      formattedIban: iban.replace(/(.{4})/g, "$1 ").trim(),
    };
  };

  const failChecksum = (rule: ChecksumRule, reason = "Account number failed bank check-digit validation"): BankAccountValidation =>
    fail(reason, rule, bankCode, branch3, rawAccount);

  switch (bankCode) {
    // 1. Bank Leumi (10) & Arab Israel Bank (34)
    case "10":
    case "34": {
      if (trimmedAccount.length > 8) {
        return failChecksum("leumi-account-types", "Leumi group account numbers have at most 8 digits");
      }
      const acc8 = rawAccount.padStart(8, "0");
      const branchDigits = digitsOf(branch3, 3);
      const body6 = digitsOf(acc8.slice(0, 6), 6);
      const check2 = Number(acc8.slice(6, 8));
      const baseSum = dot([...branchDigits, ...body6], [10, 9, 8, 7, 6, 5, 4, 3, 2]);
      const fg = acc8.slice(4, 6);
      const types = fg === "00" || fg === "20" || fg === "23"
        ? [110, 330, 340, 180, 128]
        : [330, 340, 180, 128];
      const ok = types.some((t) => {
        const mod = (baseSum + t) % 100;
        const expected = mod === 0 ? 0 : 100 - mod;
        return expected === check2;
      });
      return ok ? pass("leumi-account-types") : failChecksum("leumi-account-types");
    }

    // 2. Bank Hapoalim (12)
    case "12": {
      if (trimmedAccount.length > 6) {
        return failChecksum("mod11-branch-account", "Bank Hapoalim account numbers have at most 6 digits");
      }
      const d = [...digitsOf(branch3, 3), ...digitsOf(rawAccount, 6)];
      const rem = dot(d, [9, 8, 7, 6, 5, 4, 3, 2, 1]) % 11;
      return rem === 0 || rem === 2 || rem === 4 || rem === 6
        ? pass("mod11-branch-account")
        : failChecksum("mod11-branch-account");
    }

    // 3. Bank Yahav (04)
    case "04": {
      if (trimmedAccount.length > 6) {
        return failChecksum("mod11-branch-account", "Bank Yahav account numbers have at most 6 digits");
      }
      const d = [...digitsOf(branch3, 3), ...digitsOf(rawAccount, 6)];
      const rem = dot(d, [9, 8, 7, 6, 5, 4, 3, 2, 1]) % 11;
      return rem === 0 || rem === 2
        ? pass("mod11-branch-account")
        : failChecksum("mod11-branch-account");
    }

    // 4. Discount Bank (11) & Mercantile Discount (17)
    case "11":
    case "17": {
      if (trimmedAccount.length > 9) {
        return failChecksum("mod11-account", "Discount group account numbers have at most 9 digits");
      }
      const rem = dot(digitsOf(rawAccount, 9), [9, 8, 7, 6, 5, 4, 3, 2, 1]) % 11;
      return rem === 0 || rem === 2 || rem === 4
        ? pass("mod11-account")
        : failChecksum("mod11-account");
    }

    // 5. Mizrahi Tefahot (20) — subtract 400 only for branches 401–799 (NOT 800–999)
    case "20": {
      if (trimmedAccount.length > 6) {
        return failChecksum("mod11-branch-account", "Mizrahi Tefahot account numbers have at most 6 digits");
      }
      const effBranch = branchNum >= 401 && branchNum <= 799 ? branchNum - 400 : branchNum;
      const effBranch3 = String(effBranch).padStart(3, "0");
      const d = [...digitsOf(effBranch3, 3), ...digitsOf(rawAccount, 6)];
      const rem = dot(d, [9, 8, 7, 6, 5, 4, 3, 2, 1]) % 11;
      return rem === 0 || rem === 2 || rem === 4
        ? pass("mod11-branch-account")
        : failChecksum("mod11-branch-account");
    }

    // 6. Union Bank / Igud (13) — merged into Mizrahi Tefahot Dec 2022
    case "13": {
      if (trimmedAccount.length > 8) {
        return failChecksum("igud-mod100", "Union Bank account numbers have at most 8 digits");
      }
      const acc8 = rawAccount.padStart(8, "0");
      const d = [...digitsOf(branch3, 3), ...digitsOf(acc8.slice(0, 6), 6)];
      const sum = dot(d, [10, 9, 8, 7, 6, 5, 4, 3, 2]) + Number(acc8.slice(6, 8));
      const rem = sum % 100;
      return rem === 90 || rem === 72 || rem === 70 || rem === 60 || rem === 20
        ? pass("igud-mod100")
        : failChecksum("igud-mod100");
    }

    // 7. First International Bank (31) & PAGI (52)
    case "31":
    case "52": {
      if (trimmedAccount.length > 9) {
        return failChecksum("fibi-multistep", "FIBI group account numbers have at most 9 digits");
      }
      // Step A: 9-digit account mod 11 in {0, 6}
      const rem9 = dot(digitsOf(rawAccount, 9), [9, 8, 7, 6, 5, 4, 3, 2, 1]) % 11;
      if (rem9 === 0 || rem9 === 6) return pass("fibi-multistep");

      // Step B: rightmost 6 digits mod 11 in {0, 6}
      const last6 = rawAccount.padStart(6, "0").slice(-6);
      const rem6 = dot(digitsOf(last6, 6), [6, 5, 4, 3, 2, 1]) % 11;
      if (rem6 === 0 || rem6 === 6) return pass("fibi-multistep");

      // Step C (bank 31 only): Otsar Ha-Hayal rule (post-merger)
      if (bankCode === "31" && trimmedAccount.length <= 6 && checkOtsarHaHayal(branchNum, branch3, last6)) {
        return pass("fibi-multistep");
      }
      return failChecksum("fibi-multistep");
    }

    // 8. Bank Otsar Ha-Hayal (14)
    case "14": {
      if (trimmedAccount.length > 6) {
        return failChecksum("mod11-branch-account", "Otsar Ha-Hayal account numbers have at most 6 digits");
      }
      return checkOtsarHaHayal(branchNum, branch3, rawAccount.padStart(6, "0"))
        ? pass("mod11-branch-account")
        : failChecksum("mod11-branch-account");
    }

    // 9. Bank Massad (46)
    case "46": {
      if (trimmedAccount.length > 6) {
        return failChecksum("mod11-branch-account", "Bank Massad account numbers have at most 6 digits");
      }
      const d = [...digitsOf(branch3, 3), ...digitsOf(rawAccount, 6)];
      const rem = dot(d, [9, 8, 7, 6, 5, 4, 3, 2, 1]) % 11;
      const ok = MASSAD_REM_0_2_BRANCHES.has(branchNum) ? rem === 0 || rem === 2 : rem === 0;
      return ok ? pass("mod11-branch-account") : failChecksum("mod11-branch-account");
    }

    // 10. Bank Hadoar / Postal Bank (09)
    case "09": {
      if (trimmedAccount.length > 9) {
        return failChecksum("postal-mod10", "Postal Bank account numbers have at most 9 digits");
      }
      const rem = dot(digitsOf(rawAccount, 9), [9, 8, 7, 6, 5, 4, 3, 2, 1]) % 10;
      return rem === 0 ? pass("postal-mod10") : failChecksum("postal-mod10");
    }

    // 11. Citibank (22)
    case "22": {
      if (trimmedAccount.length > 9) {
        return failChecksum("citibank-mod11", "Citibank account numbers have 9 digits");
      }
      const acc9 = rawAccount.padStart(9, "0");
      const sum = dot(digitsOf(acc9.slice(0, 8), 8), [3, 2, 7, 6, 5, 4, 3, 2]);
      const expected = 11 - (sum % 11);
      const checkDigit = Number(acc9[8]);
      return expected === checkDigit ? pass("citibank-mod11") : failChecksum("citibank-mod11");
    }

    // 12 & 15. Bank of Jerusalem (54) & State Bank of India (39) — no MASAV check-digit rule
    case "54":
    case "39": {
      if (trimmedAccount.length > 9) {
        return failChecksum("no-checksum-rule", "Account number has more than 9 digits");
      }
      return pass("no-checksum-rule", false);
    }

    // 13. HSBC (23)
    case "23": {
      if (rawAccount.length !== 9) {
        return failChecksum("hsbc-branch-pattern", "HSBC account numbers must be 9 digits (6-digit core + 3-digit suffix)");
      }
      if (branchNum === 101) {
        const seventh = rawAccount[6];
        return seventh === "4" || seventh === "9"
          ? pass("hsbc-branch-pattern")
          : failChecksum("hsbc-branch-pattern", "HSBC branch 101 accounts must have 4 or 9 as the 7th digit");
      }
      if (branchNum === 102) {
        return rawAccount.endsWith("001")
          ? pass("hsbc-branch-pattern")
          : failChecksum("hsbc-branch-pattern", "HSBC branch 102 account must end with 001");
      }
      return failChecksum("hsbc-branch-pattern", "Only HSBC branches 101 and 102 are defined in MASAV rules");
    }

    // 14, 19, 24. One Zero (18), Ofek (15), 019 Payment Services (79) — 7 digits + 2 MOD97 check digits
    case "18":
    case "15":
    case "79": {
      if (trimmedAccount.length > 9) {
        return failChecksum("mod97-98", "Account numbers for this institution have 9 digits (7 + 2 check digits)");
      }
      const acc9 = rawAccount.padStart(9, "0");
      return checkMod97(branch3, acc9.slice(0, 7), acc9.slice(7, 9))
        ? pass("mod97-98")
        : failChecksum("mod97-98");
    }

    // 16. Bank Esh Israel (03) — 8 digits + 1 check digit, mod 11 == 0
    case "03": {
      if (trimmedAccount.length > 9) {
        return failChecksum("mod11-account", "Bank Esh account numbers have 9 digits (8 + 1 check digit)");
      }
      const rem = dot(digitsOf(rawAccount, 9), [9, 8, 7, 6, 5, 4, 3, 2, 1]) % 11;
      return rem === 0 ? pass("mod11-account") : failChecksum("mod11-account");
    }

    // 17. Global Remit (47) — 8 digits + 1 check digit, weights [9,8,6,4,3,7,2,5]
    case "47": {
      if (trimmedAccount.length > 9) {
        return failChecksum("global-remit-mod11", "Global Remit account numbers have 9 digits");
      }
      const acc9 = rawAccount.padStart(9, "0");
      const sum = dot(digitsOf(acc9.slice(0, 8), 8), [9, 8, 6, 4, 3, 7, 2, 5]);
      const expected = 11 - (sum % 11);
      return expected === Number(acc9[8])
        ? pass("global-remit-mod11")
        : failChecksum("global-remit-mod11");
    }

    // 18 & 23. Grow (35) & GMT (69) — MOD97 without zero-padding body; branches >= 900 exempt
    case "35":
    case "69": {
      const minLen = bankCode === "35" ? 6 : 5;
      const maxLen = bankCode === "35" ? 8 : 9;
      if (rawAccount.length < minLen || rawAccount.length > maxLen) {
        return failChecksum("mod97-98", `Account number must be ${minLen}–${maxLen} digits`);
      }
      if (branchNum >= 900) {
        return pass("mod97-98", false);
      }
      const body = rawAccount.slice(0, -2);
      const check2 = rawAccount.slice(-2);
      return checkMod97(String(branchNum), body, check2)
        ? pass("mod97-98")
        : failChecksum("mod97-98");
    }

    // 20. Neema Shefa Israel (21) — 8 digits, ascending weights [1..8], mod 11 in {0, 2}
    case "21": {
      if (trimmedAccount.length > 8) {
        return failChecksum("neema-mod11", "Neema account numbers have 8 digits");
      }
      const rem = dot(digitsOf(rawAccount, 8), [1, 2, 3, 4, 5, 6, 7, 8]) % 11;
      return rem === 0 || rem === 2
        ? pass("neema-mod11")
        : failChecksum("neema-mod11");
    }

    // 21. Rewire (58) — 9 digits, weights [9,2,3,4,5,6,7,8,1], mod 11 == 0
    case "58": {
      if (trimmedAccount.length > 9) {
        return failChecksum("rewire-mod11", "Rewire account numbers have 9 digits");
      }
      const rem = dot(digitsOf(rawAccount, 9), [9, 2, 3, 4, 5, 6, 7, 8, 1]) % 11;
      return rem === 0 ? pass("rewire-mod11") : failChecksum("rewire-mod11");
    }

    // 22. Isracard (01) — 4–7 digits + 3-digit branch, weights [10..1], mod 11 == 0
    case "01": {
      if (rawAccount.length < 4 || rawAccount.length > 7) {
        return failChecksum("isracard-mod11", "Isracard account numbers have 4–7 digits");
      }
      const d = [...digitsOf(branch3, 3), ...digitsOf(rawAccount, 7)];
      const rem = dot(d, [10, 9, 8, 7, 6, 5, 4, 3, 2, 1]) % 11;
      return rem === 0 ? pass("isracard-mod11") : failChecksum("isracard-mod11");
    }

    default:
      return fail(
        `Bank code ${bankCode} is not in the MASAV check-digit specification`,
        "unsupported-bank",
        bankCode,
        branch3,
        rawAccount,
      );
  }
}
