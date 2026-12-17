import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { LocalizedList, LocalizedText } from "@/i18n/localized";

/** Times of day are text "HH:mm" on the Prague wall clock. */
const HH_MM = "'^([01][0-9]|2[0-3]):[0-5][0-9]$'";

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
  /** Cakes: no Counter Stock, and a Cutoff days ahead. */
  madeToOrder: boolean("made_to_order").notNull().default(false),
  sortOrder: integer("sort_order").notNull().default(0),
  /** Public path of the photo, e.g. /products/rohlik.webp (see src/db/photos.ts). Null: no photo, the UI shows none. */
  photo: text("photo"),
  /** Short phrases per language that a Customer who does not know the name might search for. Null: none generated yet. */
  searchDescriptors: jsonb("search_descriptors").$type<LocalizedList>(),
});

/**
 * The weekly Standard Schedule: one row per Bake Run pattern. Several rows may share a Product
 * and an oven time with different weekdays (that is how Counter Stock varies per weekday).
 */
export const standardSchedule = pgTable(
  "standard_schedule",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    /** ISO weekdays: 1 = Monday ... 7 = Sunday. */
    weekdays: integer("weekdays").array().notNull(),
    /** "HH:mm", Prague wall clock. */
    ovenTime: text("oven_time").notNull(),
    /** The Cutoff is this many elapsed hours before the oven time. */
    cutoffHours: integer("cutoff_hours").notNull(),
    counterStock: integer("counter_stock").notNull(),
  },
  (t) => [
    check("standard_schedule_oven_time_format", sql`${t.ovenTime} ~ ${sql.raw(HH_MM)}`),
    check("standard_schedule_cutoff_hours_positive", sql`${t.cutoffHours} > 0`),
    check("standard_schedule_counter_stock_not_negative", sql`${t.counterStock} >= 0`),
    check(
      "standard_schedule_weekdays_valid",
      sql`cardinality(${t.weekdays}) > 0 AND ${t.weekdays} <@ ARRAY[1,2,3,4,5,6,7]`,
    ),
  ],
);

/** The unit of an ingredient: grams, millilitres or pieces. */
export const ingredientUnit = pgEnum("ingredient_unit", ["g", "ml", "ks"]);

/**
 * One ingredient of a Product's Recipe: `amount` of it (in `unit`) goes into ONE piece of the Product. The name is
 * Czech text the owner types; the same name (any case) is the same ingredient on the Shopping List, so a Product
 * has it once.
 */
export const recipeIngredients = pgTable(
  "recipe_ingredients",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** Per piece of the Product, at most 3 decimal places. */
    amount: numeric("amount", { precision: 10, scale: 3, mode: "number" }).notNull(),
    unit: ingredientUnit("unit").notNull(),
  },
  (t) => [
    uniqueIndex("recipe_ingredients_product_name_unique").on(t.productId, sql`lower(${t.name})`),
    check("recipe_ingredients_amount_positive", sql`${t.amount} > 0`),
  ],
);

/**
 * A single row (id = 1): the opening hours, the after-Cutoff share and the limits of Reservations
 * (spec: Trust and limits). All totals are in haléře.
 */
export const settings = pgTable(
  "settings",
  {
    id: integer("id").primaryKey().default(1),
    /** "HH:mm", Prague wall clock. */
    opensAt: text("opens_at").notNull(),
    closesAt: text("closes_at").notNull(),
    /** After a Bake Run's Cutoff, Reservations may take at most this share of its Counter Stock (percent, rounded down). */
    afterCutoffSharePercent: integer("after_cutoff_share_percent").notNull().default(50),
    /** New Customers and every Guest may reserve up to this total without paying. */
    newCustomerTotalMinor: integer("new_customer_total_minor").notNull().default(50_000),
    /** ... and up to this many pieces of one Product. */
    newCustomerPiecesPerProduct: integer("new_customer_pieces_per_product").notNull().default(10),
    /** Regulars may reserve up to this total without paying (the trust rule). */
    regularTotalMinor: integer("regular_total_minor").notNull().default(100_000),
    /** This many No-shows ... */
    noShowLimit: integer("no_show_limit").notNull().default(2),
    /** ... in this many days make every new Reservation wait for Staff (the trust rule). */
    noShowDays: integer("no_show_days").notNull().default(90),
    /** The most that can be paid in advance (ticket 18); above it the Customer is sent to the phone. */
    prepaidTotalMinor: integer("prepaid_total_minor").notNull().default(250_000),
  },
  (t) => [
    check("settings_single_row", sql`${t.id} = 1`),
    check("settings_opens_at_format", sql`${t.opensAt} ~ ${sql.raw(HH_MM)}`),
    check("settings_closes_at_format", sql`${t.closesAt} ~ ${sql.raw(HH_MM)}`),
    check(
      "settings_after_cutoff_share_valid",
      sql`${t.afterCutoffSharePercent} >= 0 AND ${t.afterCutoffSharePercent} <= 100`,
    ),
    check(
      "settings_limits_ordered",
      sql`0 <= ${t.newCustomerTotalMinor} AND ${t.newCustomerTotalMinor} <= ${t.regularTotalMinor} AND ${t.regularTotalMinor} <= ${t.prepaidTotalMinor}`,
    ),
    check("settings_new_customer_pieces_positive", sql`${t.newCustomerPiecesPerProduct} > 0`),
    check("settings_no_show_limit_positive", sql`${t.noShowLimit} > 0`),
    check("settings_no_show_days_positive", sql`${t.noShowDays} > 0`),
  ],
);

/**
 * The numbers of one Bake Run on one day when they differ from the Standard Schedule: a Counter Stock the
 * owner set for that day, or the numbers a run was fixed with when its Standard Schedule entry changed
 * after the Cutoff. A null `cutoffHours` is the Standard Schedule's.
 */
export const bakeRunOverrides = pgTable(
  "bake_run_overrides",
  {
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    /** The Prague calendar date of the run, YYYY-MM-DD. */
    bakeDate: date("bake_date", { mode: "string" }).notNull(),
    /** "HH:mm", Prague wall clock. */
    ovenTime: text("oven_time").notNull(),
    counterStock: integer("counter_stock").notNull(),
    cutoffHours: integer("cutoff_hours"),
  },
  (t) => [
    primaryKey({ columns: [t.productId, t.bakeDate, t.ovenTime] }),
    check("bake_run_overrides_oven_time_format", sql`${t.ovenTime} ~ ${sql.raw(HH_MM)}`),
    check("bake_run_overrides_counter_stock_not_negative", sql`${t.counterStock} >= 0`),
    check("bake_run_overrides_cutoff_hours_positive", sql`${t.cutoffHours} IS NULL OR ${t.cutoffHours} > 0`),
  ],
);

/**
 * What Staff recorded about one Bake Run in the evening (a Run Result): the pieces left over, or the time it
 * sold out. `counterStock` and `counterPieces` are the numbers the run had that day (the Standard Schedule may
 * change later): the Counter Stock, and what was really left for the counter (a late cancellation adds to it).
 */
export const runResults = pgTable(
  "run_results",
  {
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    /** The Prague calendar date of the run, YYYY-MM-DD. */
    bakeDate: date("bake_date", { mode: "string" }).notNull(),
    /** "HH:mm", Prague wall clock. */
    ovenTime: text("oven_time").notNull(),
    counterStock: integer("counter_stock").notNull(),
    counterPieces: integer("counter_pieces").notNull(),
    /** Pieces left over at closing; null when the run sold out. */
    leftover: integer("leftover"),
    /** "HH:mm", the time it sold out; null when pieces were left. */
    soldOutAt: text("sold_out_at"),
  },
  (t) => [
    primaryKey({ columns: [t.productId, t.bakeDate, t.ovenTime] }),
    check("run_results_oven_time_format", sql`${t.ovenTime} ~ ${sql.raw(HH_MM)}`),
    check("run_results_sold_out_at_format", sql`${t.soldOutAt} IS NULL OR ${t.soldOutAt} ~ ${sql.raw(HH_MM)}`),
    check("run_results_one_of_leftover_sold_out", sql`(${t.leftover} IS NULL) <> (${t.soldOutAt} IS NULL)`),
    check("run_results_counter_pieces_positive", sql`${t.counterPieces} > 0`),
    check("run_results_counter_stock_not_negative", sql`${t.counterStock} >= 0`),
    check("run_results_leftover_in_range", sql`${t.leftover} IS NULL OR (${t.leftover} >= 0 AND ${t.leftover} <= ${t.counterPieces})`),
  ],
);

/** No-show is never stored: it is derived when a pending or confirmed Reservation's pickup day has closed. */
export const reservationStatus = pgEnum("reservation_status", [
  "pending",
  "confirmed",
  "picked_up",
  "cancelled",
]);

/**
 * Payment is separate from status. "unpaid": the total is paid at the counter. "paid": paid in advance
 * (online, tickets 18-19). "refunded": paid and given back. It follows from the Reservation's `payments`
 * (see `syncPaymentState` in src/payments/service.ts): any payment not refunded is "paid", otherwise any is "refunded".
 */
export const paymentState = pgEnum("payment_state", ["unpaid", "paid", "refunded"]);

/** `phone` = entered by Staff. */
export const reservationChannel = pgEnum("reservation_channel", ["web", "telegram", "phone"]);

export const reservations = pgTable(
  "reservations",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    /** "R-" and 4 digits, unique among the open Reservations of one pickup day. */
    pickupCode: text("pickup_code").notNull(),
    status: reservationStatus("status").notNull(),
    paymentState: paymentState("payment_state").notNull().default("unpaid"),
    channel: reservationChannel("channel").notNull(),
    /**
     * The Telegram account the Reservation belongs to: the bot's Customer (channel "telegram", the phone is verified), or
     * a Customer of the Mini App (channel "web": the account is verified, the typed phone is not). Null otherwise.
     */
    telegramUserId: bigint("telegram_user_id", { mode: "number" }),
    /**
     * The signed-in Customer (Google or Telegram sign-in on the website) who made the Reservation. Null for a Guest,
     * the bot, the Mini App and Staff. Like `telegramUserId` it is a verified identity (ADR 0002); the typed phone is not.
     */
    userId: text("user_id").references(() => user.id),
    customerName: text("customer_name").notNull(),
    /** E.164, e.g. +420700000101. */
    customerPhone: text("customer_phone").notNull(),
    note: text("note"),
    /** The Prague calendar date, YYYY-MM-DD. */
    pickupDate: date("pickup_date", { mode: "string" }).notNull(),
    /** "HH:mm", Prague wall clock. */
    pickupTime: text("pickup_time").notNull(),
    /** No database default: the app sets it from now() in src/lib/clock.ts, so tests can set the clock. */
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    /** The newest Stripe Checkout Session of this Reservation (ticket 18). Null: none was started. */
    checkoutSessionId: text("checkout_session_id"),
    /** The secret in the confirmation link. The Pickup Code is short and guessable, so it is not a way in. */
    accessToken: uuid("access_token").notNull().unique().defaultRandom(),
  },
  (t) => [
    check("reservations_pickup_time_format", sql`${t.pickupTime} ~ ${sql.raw(HH_MM)}`),
    // A No-show stays open in the database, so the code is unique per pickup day: a No-show holds its code only on its
    // own (past) day. Two open Reservations of one day can never share a code.
    uniqueIndex("reservations_open_pickup_code_unique")
      .on(t.pickupCode, t.pickupDate)
      .where(sql`${t.status} IN ('pending', 'confirmed')`),
    // The desk's day list (`listDay`) and the Bake Plan walk Reservations by pickup day, in this order.
    index("reservations_pickup_idx").on(t.pickupDate, t.pickupTime, t.id),
    // The trust rule (`standingOf`) looks up a Customer's history by phone, Telegram account or signed-in user.
    index("reservations_customer_phone_idx").on(t.customerPhone),
    index("reservations_telegram_user_id_idx")
      .on(t.telegramUserId)
      .where(sql`${t.telegramUserId} IS NOT NULL`),
    index("reservations_user_id_idx")
      .on(t.userId)
      .where(sql`${t.userId} IS NOT NULL`),
  ],
);

/** How a payment was made: by card (Stripe) or by a bank transfer (QR Platba, ticket 19). */
export const paymentMethod = pgEnum("payment_method", ["card", "bank_transfer"]);

/**
 * Money that came in for a Reservation in advance: one row per Stripe Checkout Session that was paid, or per bank
 * movement that the Reservation took. A repeated webhook or bank feed cannot add a second row for the same (method, external id).
 */
export const payments = pgTable(
  "payments",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    reservationId: integer("reservation_id")
      .notNull()
      .references(() => reservations.id, { onDelete: "cascade" }),
    method: paymentMethod("method").notNull(),
    /** The Stripe Checkout Session id (cs_...) of a card payment, or the bank's id of the movement of a transfer. */
    externalId: text("external_id").notNull(),
    /** The Stripe PaymentIntent that a refund goes to. Null for a bank transfer: Staff send that money back by hand. */
    paymentIntentId: text("payment_intent_id"),
    /** In haléře. */
    amountMinor: integer("amount_minor").notNull(),
    /** Set from now() in src/lib/clock.ts, so tests can set the clock. */
    paidAt: timestamp("paid_at", { withTimezone: true }).notNull(),
    /**
     * The payment must be given back (the Reservation could not take it, or was cancelled before the Cutoff). A card payment
     * is refunded automatically; a transfer stays "paid" with this set until Staff have sent the money back.
     */
    refundDue: boolean("refund_due").notNull().default(false),
    refundId: text("refund_id"),
    refundedAt: timestamp("refunded_at", { withTimezone: true }),
  },
  (t) => [
    check("payments_amount_positive", sql`${t.amountMinor} > 0`),
    unique("payments_method_external_id_unique").on(t.method, t.externalId),
    index("payments_reservation_id_idx").on(t.reservationId),
  ],
);

/**
 * Every incoming movement that the bank feed has given (ticket 19), matched or not. `movementId` is the bank's id and makes
 * a movement that comes again count once. `reservationId` is the Reservation that took it as its payment; null means
 * unmatched (no such Reservation, the wrong amount or currency, or the Reservation could not take it), which the bakery
 * resolves by hand.
 */
export const bankMovements = pgTable(
  "bank_movements",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    movementId: text("movement_id").notNull().unique(),
    /** In haléře. */
    amountMinor: integer("amount_minor").notNull(),
    currency: text("currency").notNull(),
    /** As the bank sent it; null when the sender gave none. */
    variableSymbol: text("variable_symbol"),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull(),
    reservationId: integer("reservation_id").references(() => reservations.id, { onDelete: "cascade" }),
  },
  (t) => [check("bank_movements_amount_positive", sql`${t.amountMinor} > 0`)],
);

export const reservationItems = pgTable(
  "reservation_items",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    reservationId: integer("reservation_id")
      .notNull()
      .references(() => reservations.id, { onDelete: "cascade" }),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id),
    quantity: integer("quantity").notNull(),
    /** The Product's price when the Reservation was made, in haléře. */
    unitPriceMinor: integer("unit_price_minor").notNull(),
    /** bakeDate + ovenTime + productId identify the Bake Run the item takes from. */
    bakeDate: date("bake_date", { mode: "string" }).notNull(),
    ovenTime: text("oven_time").notNull(),
  },
  (t) => [
    check("reservation_items_quantity_positive", sql`${t.quantity} > 0`),
    check("reservation_items_oven_time_format", sql`${t.ovenTime} ~ ${sql.raw(HH_MM)}`),
    uniqueIndex("reservation_items_reservation_product_unique").on(t.reservationId, t.productId),
    // The availability, the Bake Plan and the menu read the items of a bake date and later.
    index("reservation_items_bake_date_idx").on(t.bakeDate),
  ],
);

/**
 * One row per attempt of a rate-limited action (see src/lib/rate-limit.ts). `key` is the SHA-256 of the
 * IP (or the Telegram chat id), so raw IPs are never stored. Old rows are pruned when the same bucket is checked again.
 */
export const rateLimitHits = pgTable(
  "rate_limit_hits",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    bucket: text("bucket").notNull(),
    key: text("key").notNull(),
    /** Set from now() in src/lib/clock.ts, so tests can set the clock. */
    hitAt: timestamp("hit_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("rate_limit_hits_bucket_key_idx").on(t.bucket, t.key, t.hitAt)],
);

// Better Auth's core tables, as its Drizzle adapter expects them (plus our `role` column on `user`).

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  /** "owner" for the demo owner. Customers who sign in later have none. */
  role: text("role"),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (t) => [index("session_user_id_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("account_user_id_idx").on(t.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("verification_identifier_idx").on(t.identifier)],
);

/**
 * The phone number that a Telegram account shared when it signed in on the website (Telegram's verified `phone_number`
 * claim, E.164). It links the account to that number for the trust rule (ADR 0002). Better Auth drops fields that a
 * provider profile gives for a field with `input: false`, so the phone is a table of its own, not a field of `user`.
 */
export const telegramPhones = pgTable("telegram_phones", {
  telegramUserId: bigint("telegram_user_id", { mode: "number" }).primaryKey(),
  /** E.164, e.g. +420700000101. */
  phone: text("phone").notNull(),
  /** Set from now() in src/lib/clock.ts, so tests can set the clock. */
  verifiedAt: timestamp("verified_at", { withTimezone: true }).notNull(),
});

/**
 * When a Staff member last opened the Bake Plan of a day, for "new since your last visit". One row
 * per Staff member and plan day; opening the plan upserts it.
 */
export const bakePlanVisits = pgTable(
  "bake_plan_visits",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** The Prague calendar date of the plan, YYYY-MM-DD. */
    planDate: date("plan_date", { mode: "string" }).notNull(),
    /** Set from now() in src/lib/clock.ts, so tests can set the clock. */
    visitedAt: timestamp("visited_at", { withTimezone: true }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.planDate] })],
);

/**
 * What the Telegram bot remembers of one chat. Only private chats are served, so `chat_id` is the Customer's own
 * Telegram account. The conversation is TEXT (JSON), not jsonb, on purpose: a lone surrogate or a NUL is legal
 * in JSON text but Postgres refuses it in jsonb, and then the Customer would get no answer.
 */
export const telegramChats = pgTable("telegram_chats", {
  chatId: bigint("chat_id", { mode: "number" }).primaryKey(),
  /** The assistant's `Conversation` as JSON. Null: none yet. */
  conversation: text("conversation"),
  /** The cart packed by `serialize` of src/lib/cart.ts. Null: empty. */
  cart: text("cart"),
  /** The one cart message of the chat, edited in place. Null: not sent yet. */
  cartMessageId: bigint("cart_message_id", { mode: "number" }),
  /** The newest question with buttons that the assistant asked, still waiting for a press. Null: none. */
  questionMessageId: bigint("question_message_id", { mode: "number" }),
});

/**
 * The updates the webhook has taken, so that one Telegram repeats is handled only once. Telegram keeps updates for
 * 24 hours and may restart the numbers at random after a week, so rows older than 48 hours are deleted when a new
 * update is recorded.
 */
export const telegramUpdates = pgTable(
  "telegram_updates",
  {
    updateId: bigint("update_id", { mode: "number" }).primaryKey(),
    /** Set from now() in src/lib/clock.ts, so tests can set the clock. */
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("telegram_updates_received_at_idx").on(t.receivedAt)],
);

/**
 * What Customers asked the assistant for and the bakery does not make, for the owner's list. Nothing else is kept:
 * no conversation, no IP address, no chat id, no name, no phone (the engine masks the texts before they get here).
 */
export const unmetRequests = pgTable(
  "unmet_requests",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    /** Set from now() in src/lib/clock.ts, so tests can set the clock. */
    at: timestamp("at", { withTimezone: true }).notNull(),
    phrase: text("phrase").notNull(),
    /** The request's running description. */
    description: text("description").notNull(),
    /** The language of the Customer's message: a tag such as "cs" or "en", at most 8 characters. */
    language: text("language").notNull(),
  },
  (t) => [index("unmet_requests_at_idx").on(t.at)],
);

/** One call to the language model, for the owner's AI usage page. Never the text of the call. */
export const modelCalls = pgTable(
  "model_calls",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    /** Set from now() in src/lib/clock.ts, so tests can set the clock. */
    at: timestamp("at", { withTimezone: true }).notNull(),
    /** What was asked for: "assistant_answer" or "product_texts". */
    name: text("name").notNull(),
    /** The model ID, e.g. "openai/gpt-4.1-mini"; "fake" for the fake model. */
    model: text("model").notNull(),
    /** Null: the provider gave none, or the call failed. */
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    latencyMs: integer("latency_ms").notNull(),
    /** "ok" or "failed". */
    outcome: text("outcome").notNull(),
  },
  (t) => [index("model_calls_at_idx").on(t.at)],
);
