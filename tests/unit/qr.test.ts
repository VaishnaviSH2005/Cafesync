import jsQR from "jsqr";
import { PNG } from "pngjs";
import { describe, expect, it } from "vitest";
import { qrPng, qrSvg } from "@/lib/qr";

const links = [
  "http://a.in/t/x",
  "http://10.181.151.99:3001/t/Zk3mQ9xPq1Lr7sVt2YbN8w",
  "https://cafesync.example.com/o/a-rather-long-cafe-name-in-davangere",
  "upi://pay?pa=someverylongcafename@okaxis&pn=Some%20Very%20Long%20Cafe%20Name&am=1234.50&cu=INR&tn=Bill%20123456",
];
const read = (buf: Buffer) => { const p = PNG.sync.read(buf); return jsQR(new Uint8ClampedArray(p.data), p.width, p.height)?.data; };

describe("watermarked QR codes", () => {
  it.each(links)("still scan: %s", (link) => {
    for (const width of [360, 768]) expect(read(qrPng(link, { width, dark: "#3f0a14" }))).toBe(link);
  });
  it("draws the mark into the SVG as well", () => {
    expect(qrSvg(links[0]).match(/<path/g)).toHaveLength(4);
  });
});
