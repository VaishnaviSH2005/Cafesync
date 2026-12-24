-- Takeaway tokens: numbered slots for guests who have no table. They behave like tables underneath.
CREATE TYPE "TableKind" AS ENUM ('DINE_IN', 'TAKEAWAY');

ALTER TABLE "Table"
  ADD COLUMN "kind" "TableKind" NOT NULL DEFAULT 'DINE_IN',
  ADD COLUMN "heldUntil" TIMESTAMP(3);
