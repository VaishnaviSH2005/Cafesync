-- Every café starts with four logins besides the owner, so the trial plan must have room for them.
UPDATE "Plan" SET "maxStaff" = 4 WHERE "code" = 'TRIAL' AND "maxStaff" < 4;

-- The kitchen works from the kitchen display (and marks dishes sold out); it no longer gets the Orders screen.
UPDATE "User" SET "permissions" = array_remove("permissions", 'orders.view') WHERE "preset" = 'KITCHEN';
