import { describe, expect, it } from "vitest";
import { agentConfig } from "@/lib/printer-link";
import { printerInput } from "@/schemas/billing";

const add = (target: object) => printerInput.safeParse({ name: "Counter", target }).success;

describe("printer connections", () => {
  it("accepts USB, Bluetooth, network and browser", () => {
    expect(add({ type: "windows", share: "\\\\localhost\\POS80" })).toBe(true);
    expect(add({ type: "bluetooth", port: "COM5" })).toBe(true);
    expect(add({ type: "lan", host: "192.168.1.50", port: 9100 })).toBe(true);
    expect(add({ type: "browser" })).toBe(true);
  });
  it("refuses addresses that could run something else on the counter PC", () => {
    expect(add({ type: "windows", share: "\\\\localhost\\POS&calc" })).toBe(false);
    expect(add({ type: "bluetooth", port: "COM5 & calc" })).toBe(false);
    expect(add({ type: "lan", host: "a b;c", port: 9100 })).toBe(false);
  });
  it("writes a config the agent can read", () => {
    const c = JSON.parse(agentConfig("http://x", "cpa_t", { type: "bluetooth", port: "COM5" }));
    expect(c.printers[0]).toEqual({ token: "cpa_t", type: "bluetooth", port: "COM5" });
  });
});
