"use client";

import { motion } from "framer-motion";
import { ArrowLeft, Plus } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { useT } from "@/components/guest";

/**
 * The cart as a whole screen, the way food apps do it: back arrow on top, what you chose, and the
 * order button always under the thumb. The phone's own Back button closes it too.
 */
export function CartScreen({ onClose, children, footer }: { onClose: () => void; children: ReactNode; footer: ReactNode }) {
  const t = useT();
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });

  useEffect(() => {
    // One history entry for the cart, so "back" returns to the menu and doesn't leave the page.
    if (!history.state?.cart) history.pushState({ ...history.state, cart: true }, "");
    const onPop = () => close.current();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && history.back();
    addEventListener("popstate", onPop);
    addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { removeEventListener("popstate", onPop); removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, []);

  return (
    <motion.div role="dialog" aria-modal="true" aria-label={t("Your cart")} initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={{ type: "tween", duration: 0.22 }}
      className="fixed inset-0 z-40 flex flex-col bg-background text-foreground">
      <header className="flex items-center gap-2 border-b bg-card px-2 py-2">
        <button type="button" onClick={() => history.back()} aria-label={t("Back to menu")} className="flex size-11 items-center justify-center rounded-full active:bg-cream-200"><ArrowLeft className="size-5" /></button>
        <h2 className="font-serif text-xl font-semibold">{t("Your cart")}</h2>
      </header>
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-xl space-y-3 p-3">
          {children}
          <button type="button" onClick={() => history.back()} className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-dashed bg-card text-sm font-bold text-cherry-700"><Plus className="size-4" /> {t("Add more items")}</button>
        </div>
      </div>
      <footer className="border-t bg-card px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-xl space-y-2">{footer}</div>
      </footer>
    </motion.div>
  );
}
