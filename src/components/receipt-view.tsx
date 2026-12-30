import { BILL_WATERMARK, DEFAULT_BILL } from "@/lib/bill-design";
import { formatINR } from "@/lib/money";
import type { Receipt } from "@/lib/receipt";

export type Paper = "80" | "58" | "a4";
const WIDTH: Record<Paper, string> = { "80": "max-w-[80mm]", "58": "max-w-[58mm]", a4: "max-w-2xl" };
const SIZE = { small: -1, normal: 0, large: 2 };
const BASE: Record<Paper, number> = { "80": 12, "58": 11, a4: 14 };
const FONT = { sans: "var(--font-sans, sans-serif)", serif: "Georgia, serif", mono: "ui-monospace, Consolas, monospace" };

const Row = ({ label, value, bold }: { label: string; value: string; bold?: boolean }) => (
  <div className={`flex justify-between gap-3 ${bold ? "text-[1.25em] font-bold" : ""}`}><span>{label}</span><span className="whitespace-nowrap">{value}</span></div>
);

/** The same receipt on screen, on a thermal roll, or on A4 / "Save as PDF". */
export function ReceiptView({ r, paper, qrSvg }: { r: Receipt; paper: Paper; qrSvg: string | null }) {
  const money = (p: number) => formatINR(p);
  const d = r.design ?? DEFAULT_BILL;
  return (
    <article className={`receipt relative mx-auto w-full overflow-hidden bg-white p-4 text-black shadow-card print:p-0 print:shadow-none ${WIDTH[paper]}`} style={{ fontFamily: FONT[d.font], fontSize: BASE[paper] + SIZE[d.textSize] }}>
      {/* Real text, not a background image, so browsers print it even with "background graphics" off. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-around select-none" style={{ printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" }}>
        {[0, 1, 2].map((n) => <span key={n} className="-rotate-30 font-bold tracking-widest whitespace-nowrap text-black/[0.08]" style={{ fontSize: paper === "a4" ? "4.5em" : "2.6em" }}>{BILL_WATERMARK}</span>)}
      </div>
      <header className={d.align === "left" ? "text-left" : "text-center"}>
        {d.showLogo && r.cafe.logo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={r.cafe.logo} alt="" className={`mb-2 size-14 rounded-lg object-cover ${d.align === "left" ? "" : "mx-auto"}`} />
        )}
        <h1 className="text-[1.5em] font-bold" style={{ color: paper === "a4" ? r.cafe.accent : undefined }}>{r.cafe.name}</h1>
        {d.headerNote && <p>{d.headerNote}</p>}
        {d.showAddress && <p>{r.cafe.address}</p>}
        {d.showPhone && r.cafe.phone && <p>Ph: {r.cafe.phone}</p>}
        {d.showGstin && r.cafe.gstin && <p>GSTIN: {r.cafe.gstin}</p>}
        {d.showFssai && r.cafe.fssai && <p>FSSAI: {r.cafe.fssai}</p>}
        {d.title && <p className="mt-1 font-bold tracking-wide uppercase">{d.title}</p>}
      </header>
      <div className="my-2 border-t border-dashed border-black/50 pt-2">
        <Row label={`Bill #${r.billNo}`} value={d.showDate ? new Date(r.dateIso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : ""} />
        <p>{r.table}{d.showCustomer && r.customerName ? ` · ${r.customerName}` : ""}</p>
      </div>
      {r.status !== "PAID" && <p className="my-1 text-center font-bold uppercase">{r.status === "VOID" ? "Void" : "Not yet paid"}</p>}
      <table className="w-full border-y border-dashed border-black/50">
        <thead><tr className="text-left"><th className="py-1 font-semibold">Item</th><th className="text-right font-semibold">Qty</th>{d.showRate && <th className="text-right font-semibold">Rate</th>}<th className="text-right font-semibold">Amount</th></tr></thead>
        <tbody>
          {r.items.map((i, n) => (
            <tr key={n} className="align-top">
              <td className="py-0.5 pr-2">{i.name}{d.showItemDetails && i.detail && <span className="block text-[0.9em] text-black/60">{i.detail}</span>}</td>
              <td className="text-right">{i.qty}</td>
              {d.showRate && <td className="text-right whitespace-nowrap">{money(i.unitPaise)}</td>}
              <td className="text-right whitespace-nowrap">{money(i.totalPaise)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-2 space-y-0.5">
        <Row label="Subtotal" value={money(r.subtotalPaise)} />
        {r.discountPaise > 0 && <Row label={`Discount${r.couponCode ? ` (${r.couponCode})` : ""}`} value={`− ${money(r.discountPaise)}`} />}
        {r.serviceChargePaise > 0 && <Row label="Service charge (optional)" value={money(r.serviceChargePaise)} />}
        {r.taxBreakup.filter((t) => t.cgst + t.sgst > 0).map((t) => (
          <div key={t.rateBps}>
            <Row label={`CGST ${t.rateBps / 200}% on ${money(t.taxable)}`} value={money(t.cgst)} />
            <Row label={`SGST ${t.rateBps / 200}% on ${money(t.taxable)}`} value={money(t.sgst)} />
          </div>
        ))}
        {r.roundOffPaise !== 0 && <Row label="Round off" value={money(r.roundOffPaise)} />}
        {r.tipPaise > 0 && <Row label="Tip" value={money(r.tipPaise)} />}
        <div className="border-t border-black pt-1"><Row bold label="Total" value={money(r.totalPaise)} /></div>
        {r.gstInclusive && <p className="text-[0.9em] text-black/60">Menu prices include GST.</p>}
        {r.payments.map((p, n) => <Row key={n} label={`Paid by ${p.mode === "RAZORPAY" ? "online" : p.mode}`} value={money(p.amountPaise)} />)}
      </div>
      {qrSvg && (
        <div className="mt-3 text-center">
          <p className="font-semibold">Scan to pay by UPI</p>
          <div className="mx-auto w-32" dangerouslySetInnerHTML={{ __html: qrSvg }} />
        </div>
      )}
      <p className="mt-3 border-t border-dashed border-black/50 pt-2 text-center">{r.footer}</p>
      <p className="mt-2 text-center font-bold tracking-widest">{BILL_WATERMARK}</p>
    </article>
  );
}
