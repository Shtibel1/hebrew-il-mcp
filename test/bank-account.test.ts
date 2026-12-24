import { describe, expect, it } from "vitest";
import { validateIsraeliBankAccount } from "../src/lib/bank-account.js";
import { validateIsraeliIban } from "../src/lib/iban.js";

describe("validateIsraeliBankAccount (MASAV May 2025)", () => {
  it("validates Bank Leumi (10) & Arab Israel (34) with account types and conditional 110", () => {
    // Official MASAV worked example: branch 936, account 078696-60 (type 330)
    const ok = validateIsraeliBankAccount("10", "936", "078696-60");
    expect(ok).toMatchObject({
      valid: true,
      checksumVerified: true,
      bankCode: "10",
      bankName: "Bank Leumi",
      branch: "936",
      rule: "leumi-account-types",
    });
    expect(ok.iban).toBeDefined();
    expect(validateIsraeliIban(ok.iban!).valid).toBe(true);

    // Same rule for Arab Israel Bank (34)
    expect(validateIsraeliBankAccount("34", "936", "07869660").valid).toBe(true);

    // Single-digit typo fails
    expect(validateIsraeliBankAccount("10", "936", "07869661").valid).toBe(false);

    // Account type 110 is ONLY allowed when digits 5-6 (FG) are 00, 20, or 23:
    // branch 936, body 078696 -> baseSum = 310, FG = 96.
    // If type 110 were allowed: (310 + 110) % 100 = 20 -> check = 80. Must be rejected because FG=96!
    expect(validateIsraeliBankAccount("10", "936", "07869680").valid).toBe(false);

    // When FG = 20 (e.g. branch 001, body 000020):
    // baseSum = 8*1 + 3*2 + 2*0 = 14. With type 110: (14 + 110) % 100 = 24 -> check = 76.
    expect(validateIsraeliBankAccount("10", "001", "00002076").valid).toBe(true);
  });

  it("validates Bank Hapoalim (12)", () => {
    // Official MASAV worked example: branch 571, account 04111-6
    const ok = validateIsraeliBankAccount("12", "571", "04111-6");
    expect(ok).toMatchObject({ valid: true, checksumVerified: true, bankName: "Bank Hapoalim", rule: "mod11-branch-account" });
    expect(validateIsraeliBankAccount("12", "571", "041115").valid).toBe(false);
    expect(validateIsraeliBankAccount("12", "571", "1234567").valid).toBe(false);
  });

  it("validates Bank Yahav (04)", () => {
    // Official MASAV worked example: branch 284, account 05006-7
    expect(validateIsraeliBankAccount("04", "284", "050067")).toMatchObject({
      valid: true,
      checksumVerified: true,
      bankName: "Bank Yahav",
    });
    expect(validateIsraeliBankAccount("4", "284", "050068").valid).toBe(false);
  });

  it("validates Discount (11) & Mercantile (17)", () => {
    // Official MASAV worked example: 00003201-8
    expect(validateIsraeliBankAccount("11", "001", "000032018").valid).toBe(true);
    expect(validateIsraeliBankAccount("17", "001", "000032018").valid).toBe(true);
    expect(validateIsraeliBankAccount("11", "001", "000032019").valid).toBe(false);
  });

  it("validates Mizrahi Tefahot (20) with 401–799 minus 400 and 800–999 unchanged", () => {
    // Official MASAV worked example: branch 406 (-> 006), account 160778
    expect(validateIsraeliBankAccount("20", "406", "160778")).toMatchObject({
      valid: true,
      checksumVerified: true,
      bankName: "Mizrahi Tefahot Bank",
    });
    expect(validateIsraeliBankAccount("20", "406", "160779").valid).toBe(false);

    // Branch 806 MUST NOT subtract 400:
    // 9*8 + 8*0 + 7*6 + 6*1 + 5*6 + 4*0 + 3*7 + 2*7 + 1*8 = 72+42+6+30+21+14+8 = 193, 193 % 11 = 6 (invalid!)
    expect(validateIsraeliBankAccount("20", "806", "160778").valid).toBe(false);
    // Adjust check digit by +5 (or -6): 160772 -> 187 % 11 = 0 (valid!)
    expect(validateIsraeliBankAccount("20", "806", "160772").valid).toBe(true);
  });

  it("validates Union Bank / Igud (13)", () => {
    // Official MASAV worked example: branch 607, account 117100-22
    expect(validateIsraeliBankAccount("13", "607", "11710022")).toMatchObject({
      valid: true,
      checksumVerified: true,
      rule: "igud-mod100",
    });
    expect(validateIsraeliBankAccount("13", "607", "11710023").valid).toBe(false);
  });

  it("validates FIBI (31) & PAGI (52) including Otsar Ha-Hayal fallback on 31 only", () => {
    // Official MASAV worked example: 00003201-8
    expect(validateIsraeliBankAccount("31", "001", "000032018").valid).toBe(true);
    expect(validateIsraeliBankAccount("52", "001", "000032018").valid).toBe(true);

    // Otsar Ha-Hayal account (branch 571, account 041116):
    // 9-digit sum = 0+0+0+0+20+4+3+2+6 = 35 (35 % 11 = 2, fails Step A & B).
    // Passes Step C (Otsar Ha-Hayal) on bank 31, fails on bank 52!
    expect(validateIsraeliBankAccount("31", "571", "041116").valid).toBe(true);
    expect(validateIsraeliBankAccount("52", "571", "041116").valid).toBe(false);
  });

  it("validates Otsar Ha-Hayal (14) & Massad (46) branch-specific remainders", () => {
    // Official MASAV worked example: branch 571, account 041116 (rem 0)
    expect(validateIsraeliBankAccount("14", "571", "041116").valid).toBe(true);
    expect(validateIsraeliBankAccount("46", "571", "041116").valid).toBe(true);

    // Otsar Ha-Hayal branch 361 allows rem 4, normal branch 571 does not:
    // branch 361: 9*3+8*6+7*1 = 82. account 000001 -> 83 % 11 = 6; 000003 -> 85 % 11 = 8; 000006 -> 88 % 11 = 0; 0000010 -> 92 % 11 = 4
    expect(validateIsraeliBankAccount("14", "361", "000014").valid).toBe(true); // 82 + 2*1 + 4 = 88 -> rem 0
    expect(validateIsraeliBankAccount("14", "361", "000018").valid).toBe(true); // 82 + 2*1 + 8 = 92 -> rem 4 (valid for 361)
    expect(validateIsraeliBankAccount("14", "385", "000018").valid).toBe(false); // 385 only allows rem 0 or 2

    // Massad branch 154 allows rem 2, branch 571 only allows rem 0:
    // branch 154: 9*1+8*5+7*4 = 77 (0 mod 11). Account 000002 -> sum 79 -> rem 2!
    expect(validateIsraeliBankAccount("46", "154", "000002").valid).toBe(true);
    expect(validateIsraeliBankAccount("46", "571", "041118").valid).toBe(false); // rem 2 on non-special branch
  });

  it("validates Postal Bank (09)", () => {
    // Official MASAV worked example: 059121900
    expect(validateIsraeliBankAccount("09", "001", "059121900")).toMatchObject({
      valid: true,
      checksumVerified: true,
      rule: "postal-mod10",
    });
    expect(validateIsraeliBankAccount("09", "001", "059121901").valid).toBe(false);
  });

  it("validates Citibank (22)", () => {
    // Official MASAV worked example: 70024101-7
    expect(validateIsraeliBankAccount("22", "001", "700241017")).toMatchObject({
      valid: true,
      checksumVerified: true,
      rule: "citibank-mod11",
    });
    expect(validateIsraeliBankAccount("22", "001", "700241018").valid).toBe(false);
  });

  it("handles Bank of Jerusalem (54) & State Bank of India (39) honestly as no-checksum-rule", () => {
    expect(validateIsraeliBankAccount("54", "001", "123456")).toMatchObject({
      valid: true,
      checksumVerified: false,
      rule: "no-checksum-rule",
    });
    expect(validateIsraeliBankAccount("39", "001", "123456")).toMatchObject({
      valid: true,
      checksumVerified: false,
      rule: "no-checksum-rule",
    });
  });

  it("validates HSBC (23) branch 101 and 102 patterns", () => {
    expect(validateIsraeliBankAccount("23", "101", "123456400").valid).toBe(true);
    expect(validateIsraeliBankAccount("23", "101", "123456900").valid).toBe(true);
    expect(validateIsraeliBankAccount("23", "101", "123456500").valid).toBe(false);
    expect(validateIsraeliBankAccount("23", "102", "123456001").valid).toBe(true);
    expect(validateIsraeliBankAccount("23", "102", "123456002").valid).toBe(false);
  });

  it("validates MOD97 institutions: One Zero (18), Ofek (15), 019 (79), Grow (35), GMT (69)", () => {
    // Official MASAV worked examples
    expect(validateIsraeliBankAccount("18", "001", "123456771")).toMatchObject({
      valid: true,
      checksumVerified: true,
      bankName: "One Zero Digital Bank",
      rule: "mod97-98",
    });
    expect(validateIsraeliBankAccount("18", "001", "123456770").valid).toBe(false);

    expect(validateIsraeliBankAccount("15", "001", "123456771").valid).toBe(true);
    expect(validateIsraeliBankAccount("79", "019", "012345637").valid).toBe(true);
    expect(validateIsraeliBankAccount("79", "019", "012345638").valid).toBe(false);

    // Grow (35): branch 100, account 1234593; branch >= 900 exempt
    expect(validateIsraeliBankAccount("35", "100", "1234593").valid).toBe(true);
    expect(validateIsraeliBankAccount("35", "100", "1234594").valid).toBe(false);
    expect(validateIsraeliBankAccount("35", "900", "1234500")).toMatchObject({ valid: true, checksumVerified: false });

    // GMT (69): branch 001, account 123456771; branch >= 900 exempt
    expect(validateIsraeliBankAccount("69", "001", "123456771").valid).toBe(true);
    expect(validateIsraeliBankAccount("69", "910", "1234567").valid).toBe(true);
  });

  it("validates Bank Esh (03), Global Remit (47), Neema (21), Rewire (58), Isracard (01)", () => {
    // Official MASAV worked examples
    expect(validateIsraeliBankAccount("03", "001", "247652342")).toMatchObject({
      valid: true,
      checksumVerified: true,
      bankName: "Bank Esh Israel",
    });
    expect(validateIsraeliBankAccount("03", "001", "247652341").valid).toBe(false);

    expect(validateIsraeliBankAccount("47", "001", "700241014").valid).toBe(true);
    expect(validateIsraeliBankAccount("47", "001", "700241015").valid).toBe(false);

    expect(validateIsraeliBankAccount("21", "001", "72423661").valid).toBe(true);
    expect(validateIsraeliBankAccount("21", "001", "72423662").valid).toBe(false);

    expect(validateIsraeliBankAccount("58", "001", "162144279").valid).toBe(true);
    expect(validateIsraeliBankAccount("58", "001", "162144278").valid).toBe(false);

    expect(validateIsraeliBankAccount("01", "001", "1234563").valid).toBe(true);
    expect(validateIsraeliBankAccount("01", "001", "1234564").valid).toBe(false);
  });

  it("rejects malformed inputs and unsupported bank codes cleanly", () => {
    expect(validateIsraeliBankAccount("abc", "123", "123456").valid).toBe(false);
    expect(validateIsraeliBankAccount("12", "9999", "041116").valid).toBe(false);
    expect(validateIsraeliBankAccount("12", "571", "").valid).toBe(false);
    expect(validateIsraeliBankAccount("99", "001", "123456")).toMatchObject({
      valid: false,
      rule: "unsupported-bank",
    });
  });
});
