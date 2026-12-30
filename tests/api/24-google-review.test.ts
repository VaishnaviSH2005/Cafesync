import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminDb } from "@/server/db/client";
import { Client } from "./client";
import { adminClient, cleanup, createApprovedCafe, loginAll } from "./fixtures";

type Cafe = Awaited<ReturnType<typeof createApprovedCafe>>;
let A: Cafe;
let admin: Client, owner: Client;
let token: string;
const url = "https://g.page/r/abc123/review";

beforeAll(async () => {
  A = await createApprovedCafe("grev");
  admin = await adminClient();
  [owner] = await loginAll(A.owner.email);
  token = `grev-${A.cafe.id}`;
  await adminDb.table.create({ data: { cafeId: A.cafe.id, number: 1, capacity: 4, token } });
});
afterAll(() => cleanup([A.cafe.id]));

const guestSees = async () => (await (await new Client().get(`/api/public/tables/${token}`)).json()).cafe.googleReview;
const set = (who: Client, json: object) => who.put(`/api/admin/cafes/${A.cafe.id}/features`, json);

describe("Google Maps reviews", () => {
  it("are set up by the platform admin only", async () => {
    expect((await set(owner, { googleReview: true, googleReviewUrl: url })).status).toBe(403);
    expect((await set(admin, { googleReviewUrl: "https://evil.example/review" })).status).toBe(422);
    expect((await set(admin, { googleReviewUrl: url })).status).toBe(200);
    expect(await guestSees()).toBeNull(); // saved, but the feature is still off
    expect((await set(admin, { googleReview: true })).status).toBe(200);
    expect(await guestSees()).toBe(url);
  });
});
