ALTER TYPE "public"."payment_method" ADD VALUE 'bank_transfer';--> statement-breakpoint
CREATE TABLE "bank_movements" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "bank_movements_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"movement_id" text NOT NULL,
	"amount_minor" integer NOT NULL,
	"currency" text NOT NULL,
	"variable_symbol" text,
	"received_at" timestamp with time zone NOT NULL,
	"reservation_id" integer,
	CONSTRAINT "bank_movements_movement_id_unique" UNIQUE("movement_id"),
	CONSTRAINT "bank_movements_amount_positive" CHECK ("bank_movements"."amount_minor" > 0)
);
--> statement-breakpoint
ALTER TABLE "bank_movements" ADD CONSTRAINT "bank_movements_reservation_id_reservations_id_fk" FOREIGN KEY ("reservation_id") REFERENCES "public"."reservations"("id") ON DELETE cascade ON UPDATE no action;