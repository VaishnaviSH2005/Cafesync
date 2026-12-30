import { Store } from "lucide-react";

/** The printed stand card: café name, the QR, and which table it is. */
export function QrCard({ cafe, label, svg, floor }: { cafe: string; label: string; svg: string; floor?: string | null }) {
  return (
    <article className="flex break-inside-avoid flex-col items-center rounded-[28px] border-2 border-neutral-900 bg-white px-5 py-7 print:py-4 text-center text-neutral-900 [print-color-adjust:exact] [-webkit-print-color-adjust:exact]">
      <p className="flex items-center justify-center gap-2 text-xl leading-tight font-extrabold tracking-tight uppercase"><Store className="size-5 shrink-0" />{cafe}</p>
      <p className="mt-1.5 max-w-60 text-xs font-bold tracking-wide text-neutral-500 uppercase">Contactless dining &amp; instant ordering</p>
      <div className="my-5 print:my-3 rounded-2xl border-2 border-neutral-200 p-4 shadow-md">
        {/* plain black reads best and prints best */}
        <div className="size-48 print:size-44 [&>svg]:size-full" dangerouslySetInnerHTML={{ __html: svg.replace(/(stroke|fill)="#(?!f{6})[0-9a-f]{6}"/gi, '$1="#000000"') }} />
      </div>
      <p className="rounded-2xl bg-neutral-900 px-6 py-2.5 text-2xl leading-none font-extrabold text-white">{label}</p>
      {floor && <p className="mt-1.5 text-xs font-semibold text-neutral-500">{floor}</p>}
      <p className="mt-3 max-w-64 text-sm leading-snug font-bold">Scan with Phone Camera or Google Lens to View Menu &amp; Order</p>
      <p className="mt-2 text-xs text-neutral-500">Instant Ordering • No App Download Needed</p>
      <p className="mt-3 text-[11px] font-semibold tracking-widest text-neutral-400 uppercase">Powered by CafeSync</p>
    </article>
  );
}
