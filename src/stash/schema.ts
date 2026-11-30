import { integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  role: text("role", { enum: ["admin", "staff"] }).notNull().default("staff"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});

export const venues = sqliteTable("venues", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  address: text("address").notNull(),
  /** Positive stock below this many grams counts as "running low" at this venue. */
  lowGrams: integer("low_grams").notNull().default(50),
  /** 1: open the mixes page and a new draft appears on its own when the last one is old. */
  mixAuto: integer("mix_auto").notNull().default(0),
  /** 1: an automatic mix is placed on the guest menu, not left as a draft. */
  mixPublish: integer("mix_publish").notNull().default(0),
});

export const memberships = sqliteTable(
  "memberships",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    venueId: text("venue_id")
      .notNull()
      .references(() => venues.id),
  },
  (t) => [uniqueIndex("membership_user_venue").on(t.userId, t.venueId)],
);

export const brands = sqliteTable("brands", {
  id: text("id").primaryKey(),
  name: text("name").notNull().unique(),
  sortOrder: integer("sort_order").notNull().default(0),
});

/** A line inside a brand, e.g. Darkside Core. Empty string is not stored here. */
export const lines = sqliteTable(
  "lines",
  {
    id: text("id").primaryKey(),
    brandId: text("brand_id")
      .notNull()
      .references(() => brands.id),
    name: text("name").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [uniqueIndex("line_brand_name").on(t.brandId, t.name)],
);

/**
 * One sellable position: brand + line + aroma + pack size.
 * lineId "" and packGrams 0 mean an older row that has not been filled in yet.
 * priceKopecks is the price of a single pack of that size.
 */
export const flavors = sqliteTable(
  "flavors",
  {
    id: text("id").primaryKey(),
    brandId: text("brand_id")
      .notNull()
      .references(() => brands.id),
    lineId: text("line_id").notNull().default(""),
    name: text("name").notNull(),
    packGrams: integer("pack_grams").notNull().default(0),
    priceKopecks: integer("price_kopecks"),
  },
  (t) => [uniqueIndex("flavor_position").on(t.brandId, t.lineId, t.name, t.packGrams)],
);

export const stock = sqliteTable(
  "stock",
  {
    id: text("id").primaryKey(),
    venueId: text("venue_id")
      .notNull()
      .references(() => venues.id),
    flavorId: text("flavor_id")
      .notNull()
      .references(() => flavors.id),
    grams: integer("grams").notNull().default(0),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [uniqueIndex("stock_venue_flavor").on(t.venueId, t.flavorId)],
);

export const MOVEMENT_KINDS = ["in", "out", "set", "create", "rename", "delete"] as const;
export type MovementKind = (typeof MOVEMENT_KINDS)[number];

/** Journal rows keep name snapshots and no foreign keys so history survives deletions. */
export const movements = sqliteTable("movements", {
  id: text("id").primaryKey(),
  venueId: text("venue_id").notNull(),
  flavorId: text("flavor_id").notNull(),
  flavorName: text("flavor_name").notNull(),
  brandId: text("brand_id").notNull(),
  brandName: text("brand_name").notNull(),
  userId: text("user_id").notNull(),
  userName: text("user_name").notNull(),
  kind: text("kind", { enum: MOVEMENT_KINDS }).notNull(),
  delta: integer("delta").notNull().default(0),
  gramsAfter: integer("grams_after").notNull().default(0),
  note: text("note"),
  supplyId: text("supply_id"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});

export const SUPPLY_STATUSES = ["pending", "approved"] as const;
export type SupplyStatus = (typeof SUPPLY_STATUSES)[number];

export const supplies = sqliteTable("supplies", {
  id: text("id").primaryKey(),
  venueId: text("venue_id").notNull(),
  supplier: text("supplier"),
  note: text("note"),
  userId: text("user_id").notNull(),
  userName: text("user_name").notNull(),
  /** pending waits for the admin; approved is already on the shelf. */
  status: text("status", { enum: SUPPLY_STATUSES }).notNull().default("pending"),
  totalGrams: integer("total_grams").notNull(),
  lineCount: integer("line_count").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  approvedAt: integer("approved_at", { mode: "timestamp_ms" }),
  approvedById: text("approved_by_id"),
  approvedByName: text("approved_by_name"),
});

/** Name snapshots, no foreign keys: a supply stays readable after flavors are renamed or deleted. */
export const supplyLines = sqliteTable("supply_lines", {
  id: text("id").primaryKey(),
  supplyId: text("supply_id").notNull(),
  flavorId: text("flavor_id").notNull(),
  flavorName: text("flavor_name").notNull(),
  brandId: text("brand_id").notNull(),
  brandName: text("brand_name").notNull(),
  lineName: text("line_name").notNull().default(""),
  packGrams: integer("pack_grams").notNull().default(0),
  priceKopecks: integer("price_kopecks"),
  packs: integer("packs").notNull().default(0),
  grams: integer("grams").notNull(),
});

export const MIX_STATUSES = ["draft", "menu"] as const;
export type MixStatus = (typeof MIX_STATUSES)[number];
export const MIX_SOURCES = ["shelf", "model", "auto"] as const;
export type MixSource = (typeof MIX_SOURCES)[number];

/** A bowl composed from what is actually on the shelf. Notes are a JSON array of names. */
export const mixes = sqliteTable("mixes", {
  id: text("id").primaryKey(),
  venueId: text("venue_id").notNull(),
  name: text("name").notNull(),
  zone: text("zone").notNull(),
  character: text("character").notNull(),
  profile: text("profile").notNull(),
  story: text("story").notNull(),
  notes: text("notes").notNull(),
  status: text("status", { enum: MIX_STATUSES }).notNull().default("draft"),
  source: text("source", { enum: MIX_SOURCES }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});

/** Closing-shift report pasted as free text, then parsed. */
export const shiftReports = sqliteTable("shift_reports", {
  id: text("id").primaryKey(),
  venueId: text("venue_id").notNull(),
  /** Calendar day of the shift, YYYY-MM-DD (Moscow business day from the paste). */
  shiftDate: text("shift_date").notNull(),
  totalCashRub: integer("total_cash_rub").notNull(),
  points: integer("points").notNull().default(0),
  adminName: text("admin_name").notNull(),
  hookahCount: integer("hookah_count").notNull().default(0),
  hookahCashKopecks: integer("hookah_cash_kopecks").notNull().default(0),
  rawText: text("raw_text").notNull(),
  userId: text("user_id").notNull(),
  userName: text("user_name").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});

export const SHIFT_STAFF_ROLES = ["admin", "km"] as const;
export type ShiftStaffRole = (typeof SHIFT_STAFF_ROLES)[number];

export const shiftStaff = sqliteTable("shift_staff", {
  id: text("id").primaryKey(),
  reportId: text("report_id").notNull(),
  role: text("role", { enum: SHIFT_STAFF_ROLES }).notNull(),
  name: text("name").notNull(),
  salaryRub: integer("salary_rub").notNull().default(0),
});

export const shiftHookahItems = sqliteTable("shift_hookah_items", {
  id: text("id").primaryKey(),
  reportId: text("report_id").notNull(),
  name: text("name").notNull(),
  qty: integer("qty").notNull(),
});
