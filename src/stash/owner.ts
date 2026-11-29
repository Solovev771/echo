/**
 * Owner login that works without access to Vercel env. Only the bcrypt hash is stored;
 * the password is relayed to the owner privately.
 */
export const OWNER_EMAIL = "admin@hpaura.su";
export const OWNER_PASSWORD_HASH = "$2b$12$GNfmdKejHh/HW.g/Ykdnee42sRZ9UzamgQzew/sKBEHV.MDD3Oow.";
/** Owner sessions issued before this (unix seconds) are rejected; bump it when rotating the hash. */
export const OWNER_SESSIONS_VALID_AFTER = 1795956085;
