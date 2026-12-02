CREATE TYPE "public"."ingredient_unit" AS ENUM('g', 'ml', 'ks');--> statement-breakpoint
CREATE TABLE "recipe_ingredients" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "recipe_ingredients_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"product_id" integer NOT NULL,
	"name" text NOT NULL,
	"amount" numeric(10, 3) NOT NULL,
	"unit" "ingredient_unit" NOT NULL,
	CONSTRAINT "recipe_ingredients_amount_positive" CHECK ("recipe_ingredients"."amount" > 0)
);
--> statement-breakpoint
ALTER TABLE "recipe_ingredients" ADD CONSTRAINT "recipe_ingredients_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "recipe_ingredients_product_name_unique" ON "recipe_ingredients" USING btree ("product_id",lower("name"));