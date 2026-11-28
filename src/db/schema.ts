import { integer, jsonb, pgTable, text } from "drizzle-orm/pg-core";
import type { LocalizedText } from "@/i18n/localized";

export const categories = pgTable("categories", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  slug: text("slug").notNull().unique(),
  name: jsonb("name").$type<LocalizedText>().notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const products = pgTable("products", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  slug: text("slug").notNull().unique(),
  categoryId: integer("category_id")
    .notNull()
    .references(() => categories.id),
  name: jsonb("name").$type<LocalizedText>().notNull(),
  description: jsonb("description").$type<LocalizedText>().notNull(),
  /** Price in Kč including VAT, in haléře (1 Kč = 100 haléřů). */
  priceMinor: integer("price_minor").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
});
