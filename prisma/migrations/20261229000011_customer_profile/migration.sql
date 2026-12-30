-- Profile details a café can keep about a guest. All optional; existing rows are untouched.
ALTER TABLE "Customer"
  ADD COLUMN "email" TEXT,
  ADD COLUMN "diet" TEXT,
  ADD COLUMN "birthday" DATE,
  ADD COLUMN "anniversary" DATE,
  ADD COLUMN "notes" TEXT,
  ADD COLUMN "whatsappOptIn" BOOLEAN NOT NULL DEFAULT false;
