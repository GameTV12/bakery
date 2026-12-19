-- ADR 0003: Telegram is gone. Its Reservations are website Reservations, its sign-ins are deleted, its tables and column too.
UPDATE "reservations" SET "channel" = 'web' WHERE "channel" = 'telegram';--> statement-breakpoint
DELETE FROM "account" WHERE "provider_id" = 'telegram';--> statement-breakpoint
DROP TABLE "telegram_chats" CASCADE;--> statement-breakpoint
DROP TABLE "telegram_phones" CASCADE;--> statement-breakpoint
DROP TABLE "telegram_updates" CASCADE;--> statement-breakpoint
DROP INDEX "reservations_telegram_user_id_idx";--> statement-breakpoint
ALTER TABLE "reservations" DROP COLUMN "telegram_user_id";--> statement-breakpoint
-- Postgres cannot drop a value of an enum: make the new type, cast the column to it and drop the old one.
ALTER TABLE "reservations" ALTER COLUMN "channel" SET DATA TYPE text;--> statement-breakpoint
DROP TYPE "public"."reservation_channel";--> statement-breakpoint
CREATE TYPE "public"."reservation_channel" AS ENUM('web', 'phone');--> statement-breakpoint
ALTER TABLE "reservations" ALTER COLUMN "channel" SET DATA TYPE "public"."reservation_channel" USING "channel"::"public"."reservation_channel";
