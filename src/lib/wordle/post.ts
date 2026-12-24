import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { secretClient } from "@/lib/supabase/service";
import { parseWordle, wordleLine } from "@/lib/providers/wordle/parse";

const WORDS = ["", "Genius", "Magnificent", "Impressive", "Splendid", "Great", "Phew"];

/** Stores one pasted Wordle result for the signed-in user. Returns a message for the UI. */
export async function postWordle(supabase: SupabaseClient, userId: string, text: string): Promise<{ ok: true; notice: string } | { ok: false; error: string }> {
  const r = parseWordle(text.slice(0, 600));
  if (!r) return { ok: false, error: "That doesn't look like a Wordle result. In Wordle, press Share and then paste it here." };

  // Streak: carry on from the previous day's puzzle if it was solved.
  const { data: prev } = await supabase.from("items").select("payload").eq("user_id", userId).eq("source", "wordle").eq("external_id", `wordle:${r.number - 1}`).maybeSingle();
  const prevStreak = typeof prev?.payload?.streak === "number" ? (prev.payload.streak as number) : 0;
  const streak = r.guesses === null ? 0 : prevStreak + 1;

  const svc = secretClient();
  if (!svc) return { ok: false, error: "Sharing isn't switched on yet. Check back soon." };
  const { data: n, error } = await svc.db.rpc("cron_ingest", {
    p_secret: svc.secret,
    target: userId,
    p_source: "wordle",
    rows: [{
      external_id: `wordle:${r.number}`,
      kind: "result",
      title: wordleLine(r),
      detail: r.guesses === null ? "Didn't get it this time" : WORDS[r.guesses],
      payload: { number: r.number, guesses: r.guesses, hard: r.hard, rows: r.rows, streak },
      occurred_at: new Date().toISOString(),
    }],
  });
  if (error) return { ok: false, error: "Couldn't save that. Try again in a moment." };
  if (n === 0) {
    const { data: c } = await supabase.from("connections").select("source").eq("user_id", userId).eq("source", "wordle").maybeSingle();
    return c ? { ok: true, notice: `${wordleLine(r)} was already shared.` } : { ok: false, error: "Add Wordle in Account first." };
  }
  return { ok: true, notice: `${wordleLine(r)} shared with your friends.` };
}
