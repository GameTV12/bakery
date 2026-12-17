DROP INDEX "reservations_open_pickup_code_unique";--> statement-breakpoint
CREATE INDEX "reservation_items_bake_date_idx" ON "reservation_items" USING btree ("bake_date");--> statement-breakpoint
CREATE INDEX "reservations_pickup_idx" ON "reservations" USING btree ("pickup_date","pickup_time","id");--> statement-breakpoint
CREATE INDEX "reservations_customer_phone_idx" ON "reservations" USING btree ("customer_phone");--> statement-breakpoint
CREATE INDEX "reservations_telegram_user_id_idx" ON "reservations" USING btree ("telegram_user_id") WHERE "reservations"."telegram_user_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "reservations_user_id_idx" ON "reservations" USING btree ("user_id") WHERE "reservations"."user_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "reservations_open_pickup_code_unique" ON "reservations" USING btree ("pickup_code","pickup_date") WHERE "reservations"."status" IN ('pending', 'confirmed');