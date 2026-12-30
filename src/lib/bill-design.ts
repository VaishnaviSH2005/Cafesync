/** How a café's bill looks. The owner decides all of this; the CafeSync watermark is not part of it. */
export interface BillDesign {
  title: string;
  headerNote: string;
  showLogo: boolean;
  showAddress: boolean;
  showPhone: boolean;
  showGstin: boolean;
  showFssai: boolean;
  showCustomer: boolean;
  showDate: boolean;
  showItemDetails: boolean;
  showRate: boolean;
  align: "center" | "left";
  font: "sans" | "serif" | "mono";
  textSize: "small" | "normal" | "large";
  paper: "80" | "58" | "a4";
}

export const DEFAULT_BILL: BillDesign = {
  title: "", headerNote: "", showLogo: true, showAddress: true, showPhone: true, showGstin: true, showFssai: true,
  showCustomer: true, showDate: true, showItemDetails: true, showRate: false, align: "center", font: "sans", textSize: "normal", paper: "80",
};

/** Printed on every bill, whatever the café chooses. */
export const BILL_WATERMARK = "CafeSync";

/** Read whatever is stored, falling back to the default for anything missing or odd. */
export function billDesign(raw: unknown): BillDesign {
  const s = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const d = DEFAULT_BILL;
  const bool = (k: keyof BillDesign) => (typeof s[k] === "boolean" ? s[k] : d[k]) as boolean;
  const text = (k: keyof BillDesign) => (typeof s[k] === "string" ? s[k] : d[k]) as string;
  const pick = <T extends string>(k: keyof BillDesign, options: readonly T[]) => (options.includes(s[k] as T) ? (s[k] as T) : (d[k] as T));
  return {
    title: text("title"), headerNote: text("headerNote"),
    showLogo: bool("showLogo"), showAddress: bool("showAddress"), showPhone: bool("showPhone"), showGstin: bool("showGstin"), showFssai: bool("showFssai"),
    showCustomer: bool("showCustomer"), showDate: bool("showDate"), showItemDetails: bool("showItemDetails"), showRate: bool("showRate"),
    align: pick("align", ["center", "left"]), font: pick("font", ["sans", "serif", "mono"]), textSize: pick("textSize", ["small", "normal", "large"]), paper: pick("paper", ["80", "58", "a4"]),
  };
}
