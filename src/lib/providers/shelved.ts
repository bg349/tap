/** Providers switched off for now. Code and user data are kept. Remove an id here to bring it back. */
export const SHELVED_SOURCES = ["reddit", "github"] as const;
export const isShelved = (id: string) => (SHELVED_SOURCES as readonly string[]).includes(id);
/** PostgREST `in` list for `.not("source", "in", SHELVED_IN)`. */
export const SHELVED_IN = `(${SHELVED_SOURCES.join(",")})`;
