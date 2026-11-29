CREATE TYPE "public"."payment_state" AS ENUM('unpaid', 'paid', 'refunded');--> statement-breakpoint
ALTER TABLE "reservations" ADD COLUMN "payment_state" "payment_state" DEFAULT 'unpaid' NOT NULL;