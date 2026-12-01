/**
 * Optional third-party helpers for the public site.
 * Values come from Vercel / Cursor secrets — never bake tokens into the repo.
 * Missing values = helpers stay off (local/mock fallback).
 */

export function clarityProjectId(): string {
  return (process.env.CLARITY_PROJECT_ID ?? "").trim();
}

export function niuexaAutofixToken(): string {
  return (process.env.NIUEXA_AUTOFIX_TOKEN ?? "").trim();
}

export const SITE_URL = "https://www.hpaura.su";
export const SITE_NAME = "HookahPlace Aura";
export const SITE_BRAND = "Аура";
