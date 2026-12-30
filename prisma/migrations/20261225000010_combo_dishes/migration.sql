-- A combo choice remembers which dish it stands for, so it can disappear when that dish sells out.
ALTER TABLE "Modifier" ADD COLUMN "dishId" UUID;
