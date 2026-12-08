import { compare, hash } from "bcryptjs";
import { eq, inArray } from "drizzle-orm";
import { connection } from "next/server";
import { db, raw } from "./db";
import { id } from "./ids";
import { KM_HOME_VENUE_SLUG, KM_STAFF_SEEDS } from "./km-staff";
import { ENSURE_TIMEOUT_MS } from "./net";
import { OWNER_EMAIL, OWNER_PASSWORD_HASH } from "./owner";
import { brands, memberships, users, venues } from "./schema";
import { removeExtraKorolevVenue, seedKorolevShelf } from "./korolev-seed";
import { SEED_BRANDS, SEED_VENUES } from "./seed-brands";

let ready: Promise<void> | null = null;

/** Bump when the tables or the seed change. A matching value skips the migration round trips. */
const SCHEMA_VERSION = "16";

async function schemaIsCurrent() {
  try {
    const current = await raw().execute("SELECT value FROM stash_meta WHERE key = 'schema'");
    return String(current.rows[0]?.value ?? "") === SCHEMA_VERSION;
  } catch {
    return false;
  }
}

async function writeSchemaVersion() {
  const sql = raw();
  await sql.execute(
    "CREATE TABLE IF NOT EXISTS stash_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)",
  );
  await sql.execute({
    sql: "INSERT INTO stash_meta (key, value) VALUES ('schema', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    args: [SCHEMA_VERSION],
  });
}

async function migrate() {
  const sql = raw();
  await sql.batch([
    {
      sql: `CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'staff',
      created_at INTEGER NOT NULL
    )`,
      args: [],
    },
    {
      sql: `CREATE TABLE IF NOT EXISTS venues (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      address TEXT NOT NULL
    )`,
      args: [],
    },
    {
      sql: `CREATE TABLE IF NOT EXISTS memberships (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      venue_id TEXT NOT NULL REFERENCES venues(id)
    )`,
      args: [],
    },
    {
      sql: `CREATE UNIQUE INDEX IF NOT EXISTS membership_user_venue ON memberships(user_id, venue_id)`,
      args: [],
    },
    {
      sql: `CREATE TABLE IF NOT EXISTS brands (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      sort_order INTEGER NOT NULL DEFAULT 0
    )`,
      args: [],
    },
    {
      sql: `CREATE TABLE IF NOT EXISTS flavors (
      id TEXT PRIMARY KEY,
      brand_id TEXT NOT NULL REFERENCES brands(id),
      name TEXT NOT NULL
    )`,
      args: [],
    },
    {
      sql: `CREATE UNIQUE INDEX IF NOT EXISTS flavor_brand_name ON flavors(brand_id, name)`,
      args: [],
    },
    {
      sql: `CREATE TABLE IF NOT EXISTS stock (
      id TEXT PRIMARY KEY,
      venue_id TEXT NOT NULL REFERENCES venues(id),
      flavor_id TEXT NOT NULL REFERENCES flavors(id),
      grams INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL
    )`,
      args: [],
    },
    {
      sql: `CREATE UNIQUE INDEX IF NOT EXISTS stock_venue_flavor ON stock(venue_id, flavor_id)`,
      args: [],
    },
    {
      sql: `CREATE TABLE IF NOT EXISTS movements (
      id TEXT PRIMARY KEY,
      venue_id TEXT NOT NULL,
      flavor_id TEXT NOT NULL,
      flavor_name TEXT NOT NULL,
      brand_id TEXT NOT NULL,
      brand_name TEXT NOT NULL,
      user_id TEXT NOT NULL,
      user_name TEXT NOT NULL,
      kind TEXT NOT NULL,
      delta INTEGER NOT NULL DEFAULT 0,
      grams_after INTEGER NOT NULL DEFAULT 0,
      note TEXT,
      created_at INTEGER NOT NULL
    )`,
      args: [],
    },
    {
      sql: `CREATE INDEX IF NOT EXISTS movements_venue_created ON movements(venue_id, created_at)`,
      args: [],
    },
    {
      sql: `CREATE TABLE IF NOT EXISTS supplies (
      id TEXT PRIMARY KEY,
      venue_id TEXT NOT NULL,
      supplier TEXT,
      note TEXT,
      user_id TEXT NOT NULL,
      user_name TEXT NOT NULL,
      total_grams INTEGER NOT NULL,
      line_count INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    )`,
      args: [],
    },
    {
      sql: `CREATE INDEX IF NOT EXISTS supplies_venue_created ON supplies(venue_id, created_at)`,
      args: [],
    },
    {
      sql: `CREATE TABLE IF NOT EXISTS supply_lines (
      id TEXT PRIMARY KEY,
      supply_id TEXT NOT NULL,
      flavor_id TEXT NOT NULL,
      flavor_name TEXT NOT NULL,
      brand_id TEXT NOT NULL,
      brand_name TEXT NOT NULL,
      grams INTEGER NOT NULL
    )`,
      args: [],
    },
    {
      sql: `CREATE INDEX IF NOT EXISTS supply_lines_supply ON supply_lines(supply_id)`,
      args: [],
    },
  ]);

  await sql.execute(`CREATE TABLE IF NOT EXISTS lines (
    id TEXT PRIMARY KEY,
    brand_id TEXT NOT NULL REFERENCES brands(id),
    name TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0
  )`);
  await sql.execute(
    "CREATE UNIQUE INDEX IF NOT EXISTS line_brand_name ON lines(brand_id, name)",
  );

  // Cover brand / venue filters that the unique composites do not lead with.
  await sql.execute("CREATE INDEX IF NOT EXISTS flavors_brand ON flavors(brand_id)");
  await sql.execute("CREATE INDEX IF NOT EXISTS stock_venue ON stock(venue_id)");
  await sql.execute("CREATE INDEX IF NOT EXISTS lines_brand ON lines(brand_id)");

  await ensureColumns(sql, [
    ["movements", "supply_id", "TEXT"],
    ["flavors", "line_id", "TEXT NOT NULL DEFAULT ''"],
    ["flavors", "pack_grams", "INTEGER NOT NULL DEFAULT 0"],
    ["flavors", "price_kopecks", "INTEGER"],
    ["supply_lines", "line_name", "TEXT NOT NULL DEFAULT ''"],
    ["supply_lines", "pack_grams", "INTEGER NOT NULL DEFAULT 0"],
    ["supply_lines", "price_kopecks", "INTEGER"],
    ["supply_lines", "packs", "INTEGER NOT NULL DEFAULT 0"],
    ["venues", "low_grams", "INTEGER NOT NULL DEFAULT 50"],
    ["venues", "mix_auto", "INTEGER NOT NULL DEFAULT 0"],
    ["venues", "mix_publish", "INTEGER NOT NULL DEFAULT 0"],
    // Old supplies already sat on the shelf, so they count as approved.
    ["supplies", "status", "TEXT NOT NULL DEFAULT 'approved'"],
    ["supplies", "approved_at", "INTEGER"],
    ["supplies", "approved_by_id", "TEXT"],
    ["supplies", "approved_by_name", "TEXT"],
  ]);

  // Needs line_id and pack_grams from ensureColumns on a fresh database.
  await sql.execute("DROP INDEX IF EXISTS flavor_brand_name");
  await sql.execute(
    "CREATE UNIQUE INDEX IF NOT EXISTS flavor_position ON flavors(brand_id, line_id, name, pack_grams)",
  );

  await sql.execute(`CREATE TABLE IF NOT EXISTS mixes (
    id TEXT PRIMARY KEY,
    venue_id TEXT NOT NULL,
    name TEXT NOT NULL,
    zone TEXT NOT NULL,
    character TEXT NOT NULL,
    profile TEXT NOT NULL,
    story TEXT NOT NULL,
    notes TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'draft',
    source TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`);
  await sql.execute("CREATE INDEX IF NOT EXISTS mix_venue_created ON mixes(venue_id, created_at)");
  await sql.execute(`CREATE TABLE IF NOT EXISTS stash_backups (
    id TEXT PRIMARY KEY,
    created_at INTEGER NOT NULL,
    bytes INTEGER NOT NULL,
    rows INTEGER NOT NULL,
    source TEXT NOT NULL,
    note TEXT,
    payload TEXT NOT NULL
  )`);
  await sql.execute(
    "CREATE INDEX IF NOT EXISTS stash_backups_created ON stash_backups(created_at)",
  );

  await sql.execute(`CREATE TABLE IF NOT EXISTS shift_reports (
    id TEXT PRIMARY KEY,
    venue_id TEXT NOT NULL,
    shift_date TEXT NOT NULL,
    total_cash_rub INTEGER NOT NULL,
    points INTEGER NOT NULL DEFAULT 0,
    admin_name TEXT NOT NULL,
    hookah_count INTEGER NOT NULL DEFAULT 0,
    hookah_cash_kopecks INTEGER NOT NULL DEFAULT 0,
    raw_text TEXT NOT NULL,
    user_id TEXT NOT NULL,
    user_name TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`);
  await sql.execute(
    "CREATE INDEX IF NOT EXISTS shift_reports_venue_date ON shift_reports(venue_id, shift_date)",
  );
  await sql.execute(`CREATE TABLE IF NOT EXISTS shift_staff (
    id TEXT PRIMARY KEY,
    report_id TEXT NOT NULL,
    role TEXT NOT NULL,
    name TEXT NOT NULL,
    salary_rub INTEGER NOT NULL DEFAULT 0
  )`);
  await sql.execute("CREATE INDEX IF NOT EXISTS shift_staff_report ON shift_staff(report_id)");
  await sql.execute(`CREATE TABLE IF NOT EXISTS shift_hookah_items (
    id TEXT PRIMARY KEY,
    report_id TEXT NOT NULL,
    name TEXT NOT NULL,
    qty INTEGER NOT NULL
  )`);
  await sql.execute(
    "CREATE INDEX IF NOT EXISTS shift_hookah_items_report ON shift_hookah_items(report_id)",
  );
}

async function ensureColumns(
  sql: ReturnType<typeof raw>,
  columns: Array<[table: string, column: string, definition: string]>,
) {
  const tables = [...new Set(columns.map(([table]) => table))];
  const info = await sql.execute(
    tables.map((table) => `SELECT '${table}' AS t, name AS c FROM pragma_table_info('${table}')`).join(" UNION ALL "),
  );
  const have = new Set(info.rows.map((row) => `${row.t}.${row.c}`));
  for (const [table, column, definition] of columns) {
    if (have.has(`${table}.${column}`)) continue;
    try {
      await sql.execute(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    } catch (err) {
      if (!/duplicate column/i.test(err instanceof Error ? err.message : String(err))) throw err;
    }
  }
}

async function seed() {
  const database = db();

  let allVenues = await database.query.venues.findMany();
  const missingVenues = SEED_VENUES.filter((v) => !allVenues.some((e) => e.slug === v.slug));
  if (missingVenues.length > 0) {
    await database
      .insert(venues)
      .values(missingVenues.map((v) => ({ id: id("ven"), ...v })))
      .onConflictDoNothing();
    allVenues = await database.query.venues.findMany();
  }

  for (const venue of SEED_VENUES) {
    await database
      .update(venues)
      .set({ name: venue.name, address: venue.address })
      .where(eq(venues.slug, venue.slug));
  }
  await removeExtraKorolevVenue();
  allVenues = await database.query.venues.findMany();

  // Seed brands only into an empty table so admin renames/deletions stick.
  const anyBrand = await database.query.brands.findFirst();
  if (!anyBrand) {
    await database.insert(brands).values(
      SEED_BRANDS.map((name, order) => ({ id: id("br"), name, sortOrder: order })),
    );
  }

  await seedKorolevShelf();
  await syncEnvAdmins();
  await syncKmStaff();

  // Staff: one point only (Медведково/Широкая ≠ Королёв/Стрекалова).
  await isolateStaffToOneVenue();
}

/** Once per process — avoid Turso write storms that freeze staff login. */
let kmStaffSynced = false;
/**
 * Once per process — bcrypt compare on every warm ensure made /stash/register and
 * /api/stash/health take ~1s+ under concurrent load. Env passwords only change on redeploy.
 */
let envAdminsSynced = false;

/**
 * Create the three KM staff accounts if missing. Never deletes memberships or
 * resets passwords (staff can change their own). Safe on every warm ensure.
 */
export async function syncKmStaff() {
  if (kmStaffSynced) return;
  const database = db();
  const home = await database.query.venues.findFirst({
    where: eq(venues.slug, KM_HOME_VENUE_SLUG),
  });
  if (!home) return;
  const now = new Date();
  for (const seed of KM_STAFF_SEEDS) {
    const email = seed.email.toLowerCase();
    let existing = await database.query.users.findFirst({ where: eq(users.email, email) });
    if (!existing) {
      const passwordHash = await hash(seed.password, 10);
      await database
        .insert(users)
        .values({
          id: id("usr"),
          email,
          name: seed.name,
          passwordHash,
          role: "staff",
          createdAt: now,
        })
        .onConflictDoNothing();
      existing = await database.query.users.findFirst({ where: eq(users.email, email) });
    } else if (existing.name !== seed.name && existing.role === "staff") {
      // Keep names in sync for personal reporting match; do not touch password.
      await database.update(users).set({ name: seed.name }).where(eq(users.id, existing.id));
    }
    if (!existing) continue;
    const mem = await database.query.memberships.findFirst({
      where: eq(memberships.userId, existing.id),
    });
    if (!mem) {
      await database
        .insert(memberships)
        .values({ id: id("mem"), userId: existing.id, venueId: home.id })
        .onConflictDoNothing();
    }
  }
  kmStaffSynced = true;
}

/**
 * Keep Vercel STASH_ADMIN_* passwords in sync with Turso on every cold start.
 * Full seed is skipped when schema is current — without this, admins never update
 * and production login stays 401 forever after the first migrate.
 */
export async function syncEnvAdmins() {
  if (envAdminsSynced) return;
  const database = db();
  const now = new Date();
  const adminSpecs = [
    {
      email: process.env.STASH_ADMIN_EMAIL?.trim().toLowerCase(),
      // `echo … | vercel env add` stores a trailing newline nobody can type at login.
      password: process.env.STASH_ADMIN_PASSWORD?.trim(),
      name: "Админ",
    },
    {
      email: process.env.STASH_ADMIN2_EMAIL?.trim().toLowerCase(),
      password: process.env.STASH_ADMIN2_PASSWORD?.trim(),
      name: "Админ 2",
    },
  ].filter(
    (a): a is { email: string; password: string; name: string } =>
      Boolean(a.email && a.password),
  );

  const allVenues = await database.query.venues.findMany();
  const existingAdmins = await database.query.users.findMany({
    where: inArray(users.email, [...adminSpecs.map((a) => a.email), OWNER_EMAIL]),
  });

  const adminIds: string[] = [];
  for (const admin of adminSpecs) {
    const user = existingAdmins.find((u) => u.email === admin.email);
    if (!user) {
      const passwordHash = await hash(admin.password, 10);
      // Parallel cold starts can race to create the same admin.
      const [row] = await database
        .insert(users)
        .values({
          id: id("usr"),
          email: admin.email,
          name: admin.name,
          passwordHash,
          role: "admin",
          createdAt: now,
        })
        .onConflictDoUpdate({
          target: users.email,
          set: { passwordHash, role: "admin", name: admin.name },
        })
        .returning({ id: users.id });
      adminIds.push(row.id);
      continue;
    }
    adminIds.push(user.id);
    const matches = await compare(admin.password, user.passwordHash);
    if (!matches || user.role !== "admin") {
      await database
        .update(users)
        .set({
          passwordHash: await hash(admin.password, 10),
          role: "admin",
          name: admin.name,
        })
        .where(eq(users.id, user.id));
    }
  }

  // owner.ts is the only source of the owner's password unless an env admin shares the email;
  // then login also checks the owner hash directly, so both passwords work.
  if (!adminSpecs.some((a) => a.email === OWNER_EMAIL)) {
    const owner = existingAdmins.find((u) => u.email === OWNER_EMAIL);
    if (!owner) {
      const [row] = await database
        .insert(users)
        .values({
          id: id("usr"),
          email: OWNER_EMAIL,
          name: "Владелец",
          passwordHash: OWNER_PASSWORD_HASH,
          role: "admin",
          createdAt: now,
        })
        .onConflictDoUpdate({
          target: users.email,
          set: { role: "admin", passwordHash: OWNER_PASSWORD_HASH },
        })
        .returning({ id: users.id });
      adminIds.push(row.id);
    } else {
      if (owner.role !== "admin" || owner.passwordHash !== OWNER_PASSWORD_HASH) {
        await database
          .update(users)
          .set({ role: "admin", passwordHash: OWNER_PASSWORD_HASH })
          .where(eq(users.id, owner.id));
      }
      adminIds.push(owner.id);
    }
  }

  if (allVenues.length === 0 || adminIds.length === 0) {
    envAdminsSynced = true;
    return;
  }
  const rows = adminIds.flatMap((userId) =>
    allVenues.map((venue) => ({ id: id("mem"), userId, venueId: venue.id })),
  );
  await database.insert(memberships).values(rows).onConflictDoNothing();
  envAdminsSynced = true;
}

/** Drop extra venue memberships so a staff account cannot see both points. */
async function isolateStaffToOneVenue() {
  const sql = raw();
  const extras = await sql.execute(`
    SELECT m.id AS id
    FROM memberships m
    JOIN users u ON u.id = m.user_id
    WHERE u.role = 'staff'
      AND m.id NOT IN (
        SELECT MIN(m2.id)
        FROM memberships m2
        JOIN users u2 ON u2.id = m2.user_id
        WHERE u2.role = 'staff'
        GROUP BY m2.user_id
      )
  `);
  for (const row of extras.rows) {
    await sql.execute({
      sql: "DELETE FROM memberships WHERE id = ?",
      args: [String(row.id)],
    });
  }
}

const ENSURE_MS = ENSURE_TIMEOUT_MS;

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

/**
 * Ensures schema/seed. Account sync (bcrypt) runs at most once per process unless
 * `syncAccounts` is forced — keep it on for login/register POST, skip for read pages.
 */
export async function ensureStash(opts?: { syncAccounts?: boolean }) {
  const syncAccounts = opts?.syncAccounts !== false;
  await connection();
  if (!ready) {
    ready = (async () => {
      try {
        // Warm path: skip heavy migrate/seed; account sync is optional/once.
        if (await schemaIsCurrent()) {
          if (syncAccounts) {
            await syncEnvAdmins();
            await syncKmStaff();
          }
          return;
        }
        await migrate();
        // v16: KM staff accounts + menu prices for personal reporting.
        const { reparseAllShiftReports } = await import("./shifts");
        await reparseAllShiftReports();
        // Mark current BEFORE seed so parallel cold starts do not all re-migrate
        // and pile onto Turso while Королёв shelf inserts are still running.
        await writeSchemaVersion();
        await seed();
        if (syncAccounts) {
          await syncEnvAdmins();
          await syncKmStaff();
        }
      } catch (err) {
        ready = null;
        throw err;
      }
    })();
  }
  try {
    await withTimeout(
      ready,
      ENSURE_MS,
      "База долго не отвечает. Обновите страницу или зайдите через запасной вход.",
    );
  } catch (err) {
    // Drop a stuck bootstrap so the next request can retry after Turso recovers.
    ready = null;
    throw err;
  }
  // Warm path may have finished without account sync; honor a later sync request.
  if (syncAccounts) {
    await syncEnvAdmins();
    await syncKmStaff();
  }
}
