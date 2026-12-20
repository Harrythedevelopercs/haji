import { describe, expect, it } from "vitest";
import { addDays, formatMoney, formatWeight, lineAmount, monthOf, parseNumber, statement, totals, weekOf } from "@/lib/hisab";

const ledger = {
  opening_balance: 1000,
  opening_date: "2026-12-01",
  entries: [
    { entry_date: "2026-12-10", weight: 10, rate: 100 },
    { entry_date: "2026-12-18", weight: 12.5, rate: 900 },
    { entry_date: "2026-12-24", weight: 2, rate: 50 },
    { entry_date: "2026-12-25", weight: 1, rate: 9999 },
  ],
  payments: [
    { payment_date: "2026-12-11", amount: 500 },
    { payment_date: "2026-12-20", amount: 4000 },
  ],
  adjustments: [{ adjustment_date: "2026-12-19", amount: -50 }],
};

describe("statement", () => {
  it("separates previous balance from this week, with both end days included", () => {
    expect(statement(ledger, "2026-12-18", "2026-12-24")).toEqual({
      previous: 1500, goods: 11350, adjustments: -50, received: 4000, net: 8800,
    });
  });
  it("carries this week's net into next week", () => {
    const now = statement(ledger, "2026-12-18", "2026-12-24");
    expect(statement(ledger, "2026-12-25", "2026-12-31").previous).toBe(now.net);
  });
  it("ignores an opening balance dated after the period", () => {
    expect(statement(ledger, "2026-11-01", "2026-11-30").net).toBe(0);
  });
  it("does not drift on paisa", () => {
    const entries = Array.from({ length: 1000 }, () => ({ entry_date: "2026-12-18", weight: 0.1, rate: 1 }));
    const s = statement({ ...ledger, opening_balance: 0, entries, payments: [], adjustments: [] }, "2026-12-18", "2026-12-18");
    expect(s.net).toBe(100);
  });
});

it("splits receivable and advance", () => {
  expect(totals([100, -30, 0.5])).toEqual({ receivable: 100.5, advance: 30, net: 70.5 });
});
it("rounds half a paisa away from zero", () => {
  expect(lineAmount(0.001, 5)).toBe(0.01);
  expect(lineAmount(-0.001, 5)).toBe(-0.01);
});
it("finds the Friday week across a year end", () => {
  expect(weekOf("2026-12-20", 5)).toEqual({ from: "2026-12-18", to: "2026-12-24" });
  expect(weekOf("2026-12-18", 5).from).toBe("2026-12-18");
  expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
});
it("reads Urdu digits and rejects text", () => {
  expect(parseNumber("۱۲٫۵")).toBe(12.5);
  expect(parseNumber("1,250")).toBe(1250);
  expect(parseNumber("")).toBeNull();
  expect(parseNumber("1.2.3")).toBeNull();
});
it("keeps decimals in weights", () => expect(formatWeight(12.5)).toBe("12.5"));
it("finds the last day of a month", () => {
  expect(monthOf("2028-02-10")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
  expect(monthOf("2026-12-31").to).toBe("2026-12-31");
});
it("shows paisa with two digits, whole rupees without", () => {
  expect([127152.2, 1250, -0.5, 0].map(formatMoney)).toEqual(["127,152.20", "1,250", "-0.50", "0"]);
});
