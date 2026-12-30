"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Users } from "lucide-react";
import { useCallback, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface PlanTable {
  id: string;
  number: number;
  label: string | null;
  capacity: number;
  posX: number | null;
  posY: number | null;
  shape: "ROUND" | "SQUARE" | "RECT";
  rotation: number;
  zone?: string | null;
  /** Booking state for the public page. */
  state?: "free" | "booked" | "too_small";
}

export const tableName = (t: Pick<PlanTable, "number" | "label">) => t.label?.trim() || `Table ${t.number}`;

/** Table body size in % of the plan width, growing with seats. */
function bodySize(t: PlanTable) {
  const base = 5.2 + Math.min(t.capacity, 8) * 0.55;
  return t.shape === "RECT" ? { w: base * 1.7, h: base * 0.95 } : { w: base, h: base * (16 / 10) }; // plan is 16:10, so ×1.6 keeps squares square
}

/** Chair dots placed around the table body (in the table's own pre-rotation frame). */
function chairs(t: PlanTable) {
  const n = Math.min(t.capacity, 12);
  const out: { x: number; y: number }[] = [];
  if (t.shape === "ROUND") {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      out.push({ x: 50 + Math.cos(a) * 66, y: 50 + Math.sin(a) * 66 });
    }
    return out;
  }
  // Rectangles: split chairs between the two long sides.
  const top = Math.ceil(n / 2), bottom = n - top;
  for (let i = 0; i < top; i++) out.push({ x: ((i + 1) / (top + 1)) * 100, y: -16 });
  for (let i = 0; i < bottom; i++) out.push({ x: ((i + 1) / (bottom + 1)) * 100, y: 116 });
  return out;
}

const STATE_STYLE = {
  free: "border-cherry-700 bg-cream-50 text-cherry-800 shadow-[0_2px_0_0_var(--cherry-700)]",
  booked: "border-cream-400 bg-cream-300 text-ink-400 shadow-none",
  too_small: "border-cream-400 bg-cream-200 text-ink-300 shadow-none",
} as const;

export function FloorPlan({
  tables, mode, selectedId, onSelect, onMove, onMoveEnd, className, children, hint, floors, floor, onFloor,
}: {
  tables: PlanTable[];
  mode: "edit" | "view";
  selectedId?: string | null;
  onSelect?: (id: string | null) => void;
  onMove?: (id: string, x: number, y: number) => void;
  onMoveEnd?: () => void;
  className?: string;
  children?: ReactNode;
  hint?: string;
  /** Floors or areas, in order. Left out, they are read from the tables. "" is the main floor (no area). */
  floors?: string[];
  floor?: string;
  onFloor?: (floor: string) => void;
}) {
  const plan = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const [hover, setHover] = useState<string | null>(null);

  const toPct = useCallback((e: React.PointerEvent) => {
    const r = plan.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 };
  }, []);

  // Each floor gets its own drawing, so a terrace and a ground floor never sit on top of each other.
  const list = floors ?? [...new Set(tables.map((t) => t.zone ?? ""))].sort();
  const [own, setOwn] = useState<string | null>(null);
  const wanted = floor ?? own;
  const current = wanted != null && list.includes(wanted) ? wanted : (list[0] ?? "");
  const pick = (f: string) => { setOwn(f); onFloor?.(f); onSelect?.(null); };
  const placed = tables.filter((t) => t.posX != null && t.posY != null && (list.length < 2 || (t.zone ?? "") === current));
  const hovered = placed.find((t) => t.id === hover);

  return (
    <div>
      {list.length > 1 && (
        <div className="no-scrollbar mb-3 flex gap-2 overflow-x-auto" role="tablist" aria-label="Floors and areas">
          {list.map((f) => (
            <button key={f} type="button" role="tab" aria-selected={f === current} onClick={() => pick(f)}
              className={cn("min-h-11 shrink-0 rounded-full border px-4 text-sm font-semibold", f === current ? "border-cherry-600 bg-cherry-600 text-white" : "bg-card")}>
              {f || "Main floor"} · {tables.filter((t) => (t.zone ?? "") === f).length}
            </button>
          ))}
        </div>
      )}
    {/* On a phone the room keeps its size and slides sideways, so tables stay big enough to tap. */}
    <div className="overflow-x-auto">
    <div
      ref={plan}
      className={cn("relative aspect-[16/10] w-full pointer-coarse:min-w-[34rem] touch-manipulation overflow-hidden rounded-2xl border-2 border-cream-300 select-none", className)}
      style={{
        backgroundColor: "#f6ecd9",
        backgroundImage: "linear-gradient(rgba(155,27,48,.05) 1px, transparent 1px), linear-gradient(90deg, rgba(155,27,48,.05) 1px, transparent 1px), radial-gradient(ellipse at 50% 40%, rgba(255,255,255,.55), transparent 70%)",
        backgroundSize: "5% 8%, 5% 8%, 100% 100%",
      }}
      onPointerDown={(e) => { if (mode === "edit" && e.target === e.currentTarget) onSelect?.(null); }}
      onPointerMove={(e) => {
        if (!drag.current || mode !== "edit") return;
        const p = toPct(e);
        const x = Math.round(Math.min(97, Math.max(3, p.x - drag.current.dx)) * 2) / 2;
        const y = Math.round(Math.min(95, Math.max(5, p.y - drag.current.dy)) * 2) / 2;
        onMove?.(drag.current.id, x, y);
      }}
      onPointerUp={() => { if (drag.current) { drag.current = null; onMoveEnd?.(); } }}
      onPointerLeave={() => { if (drag.current) { drag.current = null; onMoveEnd?.(); } }}
      onPointerCancel={() => { if (drag.current) { drag.current = null; onMoveEnd?.(); } }}
    >
      {/* Room furniture: entrance + counter, so the plan reads like a real café */}
      {current === (list[0] ?? "") && (
        <>
          <div className="pointer-events-none absolute right-[6%] bottom-0 left-[6%] flex h-[5%] items-center justify-center rounded-t-lg bg-cherry-700/10 text-[10px] font-bold tracking-[.2em] text-cherry-800/60 uppercase">Entrance</div>
          <div className="pointer-events-none absolute top-[3%] left-[3%] flex h-[9%] w-[22%] items-center justify-center rounded-lg bg-ink-900/10 text-[10px] font-bold tracking-[.2em] text-ink-500/70 uppercase">Counter</div>
        </>
      )}
      {children}

      {placed.map((t) => {
        const { w, h } = bodySize(t);
        const interactive = mode === "edit" || (t.state ?? "free") === "free";
        const selected = selectedId === t.id;
        const style = STATE_STYLE[t.state ?? "free"];
        return (
          <motion.button
            key={t.id}
            type="button"
            aria-label={`${tableName(t)}, seats ${t.capacity}${t.state === "booked" ? ", already booked" : t.state === "too_small" ? ", too small for your group" : ""}`}
            aria-pressed={selected}
            disabled={mode === "view" && !interactive}
            className={cn("absolute -translate-x-1/2 -translate-y-1/2 outline-none pointer-coarse:after:absolute pointer-coarse:after:-inset-2", mode === "edit" ? "touch-none cursor-grab active:cursor-grabbing" : interactive ? "cursor-pointer" : "cursor-not-allowed")}
            style={{ left: `${t.posX}%`, top: `${t.posY}%`, width: `${w}%`, height: `${h}%`, zIndex: selected || hover === t.id ? 20 : 1 }}
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: selected ? 1.08 : 1, opacity: 1 }}
            whileHover={interactive ? { scale: 1.1 } : undefined}
            transition={{ type: "spring", stiffness: 420, damping: 24 }}
            onPointerEnter={() => setHover(t.id)}
            onPointerLeave={() => setHover((h0) => (h0 === t.id ? null : h0))}
            onFocus={() => setHover(t.id)}
            onBlur={() => setHover(null)}
            onPointerDown={(e) => {
              if (mode !== "edit") return;
              e.stopPropagation();
              const p = toPct(e);
              drag.current = { id: t.id, dx: p.x - (t.posX ?? 0), dy: p.y - (t.posY ?? 0) };
              onSelect?.(t.id);
            }}
            onClick={() => { if (mode === "view" && interactive) onSelect?.(t.id); }}
          >
            <span className="relative block size-full" style={{ transform: `rotate(${t.rotation}deg)` }}>
              {chairs(t).map((c, i) => (
                <span key={i} className={cn("absolute size-[14%] min-h-1.5 min-w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full", t.state && t.state !== "free" ? "bg-cream-400" : "bg-cherry-300")} style={{ left: `${c.x}%`, top: `${c.y}%`, aspectRatio: "1" }} />
              ))}
              <span className={cn("absolute inset-0 flex items-center justify-center border-2 font-serif text-[clamp(10px,1.6vw,18px)] font-bold transition-colors",
                t.shape === "ROUND" ? "rounded-full" : "rounded-lg", style, selected && "ring-4 ring-cherry-300")}>
                <span style={{ transform: `rotate(${-t.rotation}deg)` }}>{t.number}</span>
              </span>
            </span>
          </motion.button>
        );
      })}

      {/* Name tooltip that follows the hovered table */}
      <AnimatePresence>
        {hovered && (
          <motion.div
            key={hovered.id}
            role="tooltip"
            initial={{ opacity: 0, y: 6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-full rounded-xl bg-ink-900 px-3.5 py-2 text-cream-50 shadow-xl"
            style={{ left: `${Math.min(88, Math.max(12, hovered.posX!))}%`, top: `calc(${hovered.posY}% - ${bodySize(hovered).h / 2}% - 10px)` }}
          >
            <p className="font-serif text-base leading-tight font-semibold whitespace-nowrap">{tableName(hovered)}</p>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs whitespace-nowrap text-cream-300">
              <Users className="size-3" /> Seats {hovered.capacity}{hovered.zone ? ` · ${hovered.zone}` : ""}
            </p>
            {mode === "view" && (
              <p className={cn("mt-1 text-[11px] font-bold tracking-wide uppercase", hovered.state === "free" || !hovered.state ? "text-green-400" : "text-cherry-300")}>
                {hovered.state === "booked" ? "Booked for this time" : hovered.state === "too_small" ? "Too small for your group" : "Available — tap to reserve"}
              </p>
            )}
            <span className="absolute top-full left-1/2 size-2.5 -translate-x-1/2 -translate-y-1.5 rotate-45 bg-ink-900" />
          </motion.div>
        )}
      </AnimatePresence>

      {hint && placed.length === 0 && <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm font-medium text-ink-400">{hint}</div>}
    </div>
    </div>
    </div>
  );
}
