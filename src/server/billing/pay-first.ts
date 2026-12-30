import { cafeSettings } from "@/lib/cafe-settings";
import { moduleOn } from "@/lib/modules";

/** "Pay first for takeaway": a takeaway guest's order reaches the kitchen only once the money is taken. */
export const payFirstOn = (flags: unknown, settings: unknown) => moduleOn(flags, "payFirst") && cafeSettings(settings).payFirstTakeaway;

/** Guest takeaway tokens only; tables, rooms and the counter's own slots (2001+) are not affected. */
export const isTakeawayToken = (t: { kind: string; number: number }) => t.kind === "TAKEAWAY" && t.number <= 2000;
