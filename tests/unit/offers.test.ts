import { describe, expect, it } from "vitest";
import { offerSaving, offerState } from "@/lib/offers";

const pct = { id: "p", type: "PERCENT" as const, value: 1000, minOrderPaise: 0, maxDiscountPaise: 3000 };
const flat = { id: "f", type: "FLAT" as const, value: 5000, minOrderPaise: 40_000, maxDiscountPaise: null };

describe("offers", () => {
  it("uses whichever saves the most, within its minimum and cap", () => {
    expect(offerSaving([pct, flat], 20_000)).toMatchObject({ offer: { id: "p" }, savingPaise: 2000 });
    expect(offerSaving([pct, flat], 40_000)).toMatchObject({ offer: { id: "f" }, savingPaise: 5000 });
    expect(offerSaving([pct], 90_000).savingPaise).toBe(3000);
    expect(offerSaving([flat], 10_000)).toEqual({ offer: null, savingPaise: 0 });
  });

  it("counts both the first and the last day", () => {
    const o = { startsOn: "2027-01-01", endsOn: "2027-01-03", isPublished: true };
    expect(offerState(o, "2026-12-31")).toBe("scheduled");
    expect(offerState(o, "2027-01-01")).toBe("live");
    expect(offerState(o, "2027-01-03")).toBe("live");
    expect(offerState(o, "2027-01-04")).toBe("ended");
    expect(offerState({ ...o, isPublished: false }, "2027-01-02")).toBe("draft");
  });
});
