-- La mention « via Claude » devient « via <assistant> » (Claude, ChatGPT, Codex…).
ALTER TABLE "taches" ADD COLUMN "via_assistant" TEXT;
UPDATE "taches" SET "via_assistant" = 'Claude' WHERE "via_claude" = true;
ALTER TABLE "taches" DROP COLUMN "via_claude";
