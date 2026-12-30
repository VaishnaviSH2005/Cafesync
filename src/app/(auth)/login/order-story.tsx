"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

/** One sample order, followed from the table to the till. Illustrative figures, not real data. */
const STEPS = [
  { tab: "Guest orders", title: "Table 4", note: "Scanned the QR. No app, no sign-in.", stamp: "Sent" },
  { tab: "Kitchen cooks", title: "Kitchen ticket", note: "On the kitchen screen the moment it is sent.", stamp: "Preparing" },
  { tab: "You bill", title: "Bill", note: "GST worked out. Cash, UPI or card.", stamp: "Paid" },
] as const;

const ITEMS = [
  { qty: 2, name: "Benne Dose", amount: "160.00" },
  { qty: 1, name: "Filter Coffee", amount: "30.00" },
];

// The torn lower edge of the printed slip.
const TORN = "polygon(0 0,100% 0,100% calc(100% - 9px)," + Array.from({ length: 21 }, (_, i) => `${100 - i * 5}% ${i % 2 ? "100%" : "calc(100% - 9px)"}`).join(",") + ")";

export function OrderStory() {
  const [step, setStep] = useState(0);
  const [held, setHeld] = useState(false);
  const still = useReducedMotion();

  useEffect(() => {
    if (held || still) return;
    const t = setTimeout(() => setStep((s) => (s + 1) % STEPS.length), 3800);
    return () => clearTimeout(t);
  }, [step, held, still]);

  const s = STEPS[step];
  return (
    <div className="w-full max-w-sm" onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
      <ol className="mb-6 grid grid-cols-3 gap-2">
        {STEPS.map((x, i) => (
          <li key={x.tab}>
            <button type="button" onClick={() => setStep(i)} aria-current={i === step ? "step" : undefined}
              className={cn("w-full border-t-2 pt-2.5 text-left text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cream-100",
                i <= step ? "border-cream-100 text-cream-100" : "border-cream-100/25 text-cream-100/60 hover:text-cream-100")}>
              {x.tab}
            </button>
          </li>
        ))}
      </ol>

      <div className="drop-shadow-[0_24px_28px_rgb(40_5_12/0.45)]">
        <div className="min-h-[19rem] -rotate-1 rounded-t-md bg-cream-50 px-6 pt-5 pb-8 text-ink-900" style={{ clipPath: TORN }}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={step} initial={{ opacity: 0, y: still ? 0 : 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.22 }}>
              <div className="flex items-center justify-between gap-3">
                <p className="font-serif text-2xl font-semibold">{s.title}</p>
                <motion.span initial={{ scale: still ? 1 : 1.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.25, type: "spring", stiffness: 420, damping: 22 }}
                  className="-rotate-6 rounded-md border-2 border-cherry-600 px-2.5 py-0.5 font-serif text-base font-semibold text-cherry-600">{s.stamp}</motion.span>
              </div>
              <ul className="mt-4 space-y-2 border-t border-dashed border-cream-400 pt-4 text-[15px] tabular-nums">
                {ITEMS.map((it) => (
                  <li key={it.name} className="flex justify-between gap-3">
                    <span><b className="mr-2">{it.qty} ×</b>{it.name}</span>
                    {step !== 1 && <span>₹{it.amount}</span>}
                  </li>
                ))}
              </ul>
              {step === 1 && <p className="mt-3 rounded-md bg-cream-200 px-3 py-2 text-sm font-medium">Note: less spicy chutney</p>}
              {step === 2 && (
                <dl className="mt-3 space-y-1 border-t border-dashed border-cream-400 pt-3 text-sm text-ink-500 tabular-nums">
                  <div className="flex justify-between"><dt>CGST 2.5%</dt><dd>₹4.75</dd></div>
                  <div className="flex justify-between"><dt>SGST 2.5%</dt><dd>₹4.75</dd></div>
                  <div className="flex justify-between"><dt>Round off</dt><dd>₹0.50</dd></div>
                  <div className="flex justify-between pt-1 text-base font-bold text-ink-900"><dt>Total</dt><dd>₹200.00</dd></div>
                </dl>
              )}
              <p className="mt-4 text-sm text-muted-foreground">{s.note}</p>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
      <p className="mt-3 text-xs text-cream-200/70">Sample order</p>
    </div>
  );
}
