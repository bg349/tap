/** Apps whose rows are song plays (same payload shape: artist, track, imageUrl, url). Last.fm is shelved, so ListenBrainz and Spotify must count everywhere it did. */
export const MUSIC_SOURCES: readonly string[] = ["lastfm", "spotify", "listenbrainz"];
export const isMusic = (source: string) => MUSIC_SOURCES.includes(source);
/** A "now playing" row. It is not a play: the scrobble it later becomes is the play, so it never counts toward totals. */
export const isNowPlaying = (source: string, kind: string) => isMusic(source) && kind !== "track";
