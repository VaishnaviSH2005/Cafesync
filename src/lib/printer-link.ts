/** How a thermal printer is plugged in. USB, Bluetooth and network printers are driven by the print agent on the counter PC. */
export type PrinterLink =
  | { type: "windows"; share: string }
  | { type: "bluetooth"; port: string }
  | { type: "lan"; host: string; port: number }
  | { type: "browser" };

export const LINKS = [
  { value: "windows", label: "USB" },
  { value: "bluetooth", label: "Bluetooth" },
  { value: "lan", label: "Wi-Fi / LAN" },
  { value: "browser", label: "Browser" },
] as const;

export const linkLabel = (target: unknown) => LINKS.find((l) => l.value === (target as { type?: string } | null)?.type)?.label ?? null;

/** The config.json for the print agent, ready to paste. */
export function agentConfig(server: string, token: string, target: unknown) {
  const t = (target as PrinterLink | null)?.type && (target as PrinterLink).type !== "browser" ? (target as object) : { type: "windows", share: "\\\\localhost\\POS80" };
  return JSON.stringify({ server, intervalMs: 3000, printers: [{ token, ...t }] }, null, 2);
}
