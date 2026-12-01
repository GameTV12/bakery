CREATE TABLE "run_results" (
	"product_id" integer NOT NULL,
	"bake_date" date NOT NULL,
	"oven_time" text NOT NULL,
	"counter_stock" integer NOT NULL,
	"counter_pieces" integer NOT NULL,
	"leftover" integer,
	"sold_out_at" text,
	CONSTRAINT "run_results_product_id_bake_date_oven_time_pk" PRIMARY KEY("product_id","bake_date","oven_time"),
	CONSTRAINT "run_results_oven_time_format" CHECK ("run_results"."oven_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
	CONSTRAINT "run_results_sold_out_at_format" CHECK ("run_results"."sold_out_at" IS NULL OR "run_results"."sold_out_at" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
	CONSTRAINT "run_results_one_of_leftover_sold_out" CHECK (("run_results"."leftover" IS NULL) <> ("run_results"."sold_out_at" IS NULL)),
	CONSTRAINT "run_results_counter_pieces_positive" CHECK ("run_results"."counter_pieces" > 0),
	CONSTRAINT "run_results_counter_stock_not_negative" CHECK ("run_results"."counter_stock" >= 0),
	CONSTRAINT "run_results_leftover_in_range" CHECK ("run_results"."leftover" IS NULL OR ("run_results"."leftover" >= 0 AND "run_results"."leftover" <= "run_results"."counter_pieces"))
);
--> statement-breakpoint
ALTER TABLE "run_results" ADD CONSTRAINT "run_results_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;