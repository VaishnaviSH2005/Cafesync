-- Offers a café publishes for a range of days. The best live one is taken off the bill automatically.
CREATE TABLE "Offer" (
  "id" UUID NOT NULL,
  "cafeId" UUID NOT NULL DEFAULT (current_setting('app.cafe_id'::text, true))::uuid,
  "title" TEXT NOT NULL,
  "details" TEXT,
  "type" "DiscountType" NOT NULL,
  "value" INTEGER NOT NULL,
  "minOrderPaise" INTEGER NOT NULL DEFAULT 0,
  "maxDiscountPaise" INTEGER,
  "startsOn" DATE NOT NULL,
  "endsOn" DATE NOT NULL,
  "isPublished" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "deletedAt" TIMESTAMP(3),
  CONSTRAINT "Offer_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Offer_dates" CHECK ("endsOn" >= "startsOn"),
  CONSTRAINT "Offer_amounts" CHECK ("value" > 0 AND "minOrderPaise" >= 0 AND ("type" <> 'PERCENT' OR "value" <= 10000))
);
CREATE INDEX "Offer_cafeId_endsOn_idx" ON "Offer"("cafeId", "endsOn");
ALTER TABLE "Offer" ADD CONSTRAINT "Offer_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "Cafe"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Offer" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Offer" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "Offer" USING ("cafeId" = app_current_cafe()) WITH CHECK ("cafeId" = app_current_cafe());
GRANT SELECT, INSERT, UPDATE, DELETE ON "Offer" TO cafeos_app;

ALTER TABLE "Bill" ADD COLUMN "offerId" UUID;
ALTER TABLE "Bill" ADD CONSTRAINT "Bill_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "Offer"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE TRIGGER "Bill_offer_same_tenant" BEFORE INSERT OR UPDATE ON "Bill"
  FOR EACH ROW EXECUTE FUNCTION assert_same_tenant('Offer', 'offerId');
