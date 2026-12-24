/** A database or service read failed. Callers either say so quietly or let the page's retry screen show; they never pretend the answer was "none". */
export class LookupFailed extends Error {
  constructor(what: string) { super(`Couldn't load ${what}`); this.name = "LookupFailed"; }
}

/** The error PostgREST gives when a database function or column has not been installed yet (pending SQL). */
export function isMissingFeature(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return error.code === "PGRST202" || error.code === "42883" || error.code === "42703" || error.code === "PGRST204" || /does not exist|could not find the function/i.test(error.message ?? "");
}
