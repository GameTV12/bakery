CREATE TYPE "public"."payment_method" AS ENUM('card');--> statement-breakpoint
CREATE TABLE "payments" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "payments_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"reservation_id" integer NOT NULL,
	"method" "payment_method" NOT NULL,
	"external_id" text NOT NULL,
	"payment_intent_id" text,
	"amount_minor" integer NOT NULL,
	"paid_at" timestamp with time zone NOT NULL,
	"refund_due" boolean DEFAULT false NOT NULL,
	"refund_id" text,
	"refunded_at" timestamp with time zone,
	CONSTRAINT "payments_method_external_id_unique" UNIQUE("method","external_id"),
	CONSTRAINT "payments_amount_positive" CHECK ("payments"."amount_minor" > 0)
);
--> statement-breakpoint
ALTER TABLE "reservations" ADD COLUMN "checkout_session_id" text;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_reservation_id_reservations_id_fk" FOREIGN KEY ("reservation_id") REFERENCES "public"."reservations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "payments_reservation_id_idx" ON "payments" USING btree ("reservation_id");