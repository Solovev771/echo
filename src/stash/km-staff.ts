/**
 * Hookah masters with staff logins. Seeded on schema bump / ensure.
 * Passwords are temporary — admin can reset them in «Сотрудники».
 */
export const KM_STAFF_SEEDS = [
  {
    name: "Егор",
    email: "egor@hpaura.su",
    /** Temporary — change in Team after first login if needed. */
    password: "AuraEgor2026",
  },
  {
    name: "Даниил",
    email: "daniil@hpaura.su",
    password: "AuraDaniil2026",
  },
  {
    name: "Михаил",
    email: "mikhail@hpaura.su",
    password: "AuraMikhail2026",
  },
] as const;

/** Venue slug where these KM work (shift reports live here). */
export const KM_HOME_VENUE_SLUG = "shirokaya";
