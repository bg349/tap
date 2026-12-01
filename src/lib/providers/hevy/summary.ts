export interface HevyWorkout {
  id: string;
  title: string;
  startTime: string;
  endTime: string | null;
  exercises: number;
  sets: number;
  volumeKg: number;
  minutes: number | null;
  top: string[];
}

export interface RawWorkout {
  id: string; title?: string; start_time?: string; end_time?: string;
  exercises?: { title?: string; sets?: { type?: string; weight_kg?: number | null; reps?: number | null }[] }[];
}

export function summarizeWorkout(w: RawWorkout): HevyWorkout {
  const ex = w.exercises ?? [];
  let sets = 0, volume = 0;
  for (const e of ex) for (const s of e.sets ?? []) {
    if (s.type === "warmup") continue;
    sets++;
    volume += (s.weight_kg ?? 0) * (s.reps ?? 0);
  }
  const start = w.start_time ?? "";
  const end = w.end_time ?? null;
  const mins = start && end ? Math.round((Date.parse(end) - Date.parse(start)) / 60000) : null;
  return {
    id: w.id,
    title: (w.title ?? "Workout").trim() || "Workout",
    startTime: start,
    endTime: end,
    exercises: ex.length,
    sets,
    volumeKg: Math.round(volume),
    minutes: mins != null && mins > 0 && mins < 1440 ? mins : null,
    top: ex.map((e) => e.title ?? "").filter(Boolean).slice(0, 3),
  };
}


export function describeWorkout(w: { exercises: number; sets: number; volumeKg: number; minutes: number | null }): string {
  const bits = [
    w.minutes ? (w.minutes >= 60 ? `${Math.floor(w.minutes / 60)}h ${w.minutes % 60}m` : `${w.minutes} min`) : null,
    `${w.exercises} exercise${w.exercises === 1 ? "" : "s"}`,
    `${w.sets} set${w.sets === 1 ? "" : "s"}`,
    w.volumeKg > 0 ? `${w.volumeKg.toLocaleString("en-US")} kg lifted` : null,
  ];
  return bits.filter(Boolean).join(" · ");
}
