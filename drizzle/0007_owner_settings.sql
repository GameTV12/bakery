CREATE TABLE "bake_run_overrides" (
	"product_id" integer NOT NULL,
	"bake_date" date NOT NULL,
	"oven_time" text NOT NULL,
	"counter_stock" integer NOT NULL,
	"cutoff_hours" integer,
	CONSTRAINT "bake_run_overrides_product_id_bake_date_oven_time_pk" PRIMARY KEY("product_id","bake_date","oven_time"),
	CONSTRAINT "bake_run_overrides_oven_time_format" CHECK ("bake_run_overrides"."oven_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
	CONSTRAINT "bake_run_overrides_counter_stock_not_negative" CHECK ("bake_run_overrides"."counter_stock" >= 0),
	CONSTRAINT "bake_run_overrides_cutoff_hours_positive" CHECK ("bake_run_overrides"."cutoff_hours" IS NULL OR "bake_run_overrides"."cutoff_hours" > 0)
);
--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "search_descriptors" jsonb;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "new_customer_total_minor" integer DEFAULT 50000 NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "new_customer_pieces_per_product" integer DEFAULT 10 NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "regular_total_minor" integer DEFAULT 100000 NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "no_show_limit" integer DEFAULT 2 NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "no_show_days" integer DEFAULT 90 NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "prepaid_total_minor" integer DEFAULT 250000 NOT NULL;--> statement-breakpoint
ALTER TABLE "bake_run_overrides" ADD CONSTRAINT "bake_run_overrides_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_limits_ordered" CHECK (0 <= "settings"."new_customer_total_minor" AND "settings"."new_customer_total_minor" <= "settings"."regular_total_minor" AND "settings"."regular_total_minor" <= "settings"."prepaid_total_minor");--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_new_customer_pieces_positive" CHECK ("settings"."new_customer_pieces_per_product" > 0);--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_no_show_limit_positive" CHECK ("settings"."no_show_limit" > 0);--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_no_show_days_positive" CHECK ("settings"."no_show_days" > 0);