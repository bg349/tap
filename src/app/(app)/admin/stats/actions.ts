"use server";

import { revalidatePath } from "next/cache";
import { createClient, getUser } from "@/lib/supabase/server";

/** Close one report (reviewed or dismissed). The database function checks that the caller is the owner. */
export async function closeReport(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id) || !["reviewed", "dismissed"].includes(status)) return;
  if (!(await getUser())) return;
  const supabase = await createClient();
  await supabase.rpc("admin_close_report", { p_id: id, p_status: status });
  revalidatePath("/admin/stats");
}
