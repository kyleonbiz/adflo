"use server";

import { redirect } from "next/navigation";
import { TRIAL_DAYS } from "@/lib/billing/trial";
import { trialStaffNotice, trialWelcomeEmail, TRIAL_NOTIFY_DEFAULT } from "@/lib/mail/trial-email";
import { onboardingMailReady, sendMail, sendOnboardingEmail } from "@/lib/mail/onboarding";
import { ONBOARDING_FROM_DEFAULT } from "@/lib/mail/onboarding-email";
import { CANONICAL_ORIGIN, siteOrigin } from "@/lib/site-url";
import { parseTrialKind, starterRecords, type TrialKind } from "@/lib/samples/starter";
import { trialStarted } from "@/lib/discord/events";
import { notifyStaff } from "@/lib/discord/notify";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { createServerSupabase } from "@/lib/supabase/server";

export interface StartState { error?: string }

type Db = Awaited<ReturnType<typeof createServerSupabase>>;

/**
 * A few example records in a new trial's workspace (three licenses and two vendors from the contractor or property manager sample), so the
 * owner sees how things look. Only when the workspace has no licenses yet, so a repeat start never adds them twice.
 * The owner can delete them like any record.
 */
async function addExamples(supabase: Db, userId: string, kind: TrialKind): Promise<void> {
  const { data: m } = await supabase.from("workspace_members").select("workspace_id").eq("user_id", userId).maybeSingle();
  const workspaceId = m?.workspace_id as string | undefined;
  if (!workspaceId) return;
  const { count } = await supabase.from("workspace_records").select("id", { count: "exact", head: true }).eq("workspace_id", workspaceId).eq("kind", "licenses");
  if ((count ?? 0) > 0) return;
  const sample = starterRecords(kind, new Date().toISOString().slice(0, 10));
  if (!sample) return;
  const picks: [string, { id: string }[]][] = [["licenses", sample.licenses], ["vendors", sample.vendors]];
  for (const [kind, rows] of picks) {
    const { error } = await supabase.from("workspace_records").upsert(
      rows.map((r) => ({ workspace_id: workspaceId, kind, id: r.id, data: r })), { onConflict: "workspace_id,kind,id" });
    if (error) return;
    await supabase.from("workspace_record_sets").upsert({ workspace_id: workspaceId, kind }, { onConflict: "workspace_id,kind", ignoreDuplicates: true });
  }
}

const dateLabel = (iso: string) => new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "America/New_York" });

/** Starts the signed-in person's free trial (with its own empty workspace), adds a few example records, emails them, and opens the app. */
export async function startTrial(_prev: StartState, form: FormData): Promise<StartState> {
  const company = String(form.get("company") ?? "").trim();
  const name = String(form.get("name") ?? "").trim();
  const kind = parseTrialKind(form.get("kind"));
  if (company.length < 2 || company.length > 80) return { error: "Enter your company name (2 to 80 characters)." };
  if (name.length < 2 || name.length > 120) return { error: "Enter your name." };
  if (!getSupabaseEnv()) redirect("/app/overview");
  const supabase = await createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login?next=/start");
  const { data, error } = await supabase.rpc("start_trial", { p_company: company, p_name: name });
  if (error) {
    // The function's own messages are written for people; anything else is a plain failure.
    const known = ["company name", "already exists", "invitation", "already belongs", "Staff accounts", "already have a workspace"].some((s) => error.message.includes(s));
    return { error: known ? error.message : "We could not start your trial. Try again, or email support@adflo.pro." };
  }
  // A failure adding examples never stops the trial from starting.
  await addExamples(supabase, auth.user.id, kind).catch(() => undefined);
  const row = (Array.isArray(data) ? data[0] : data) as { trial_ends_at?: string } | null;
  // Only a brand-new trial sends mail (asking again returns the same trial, ending TRIAL_DAYS days from now).
  const endsAt = row?.trial_ends_at;
  const fresh = !!endsAt && new Date(endsAt).getTime() - Date.now() > (TRIAL_DAYS * 86_400 - 120) * 1000;
  if (fresh) await notifyStaff(trialStarted({ company, name, email: auth.user.email ?? "", endsOn: dateLabel(endsAt) }));
  if (fresh && onboardingMailReady()) {
    const origin = siteOrigin(CANONICAL_ORIGIN); // links in email point at the real site, never a preview address
    const email = auth.user.email ?? "";
    const endsOn = dateLabel(endsAt);
    const welcome = trialWelcomeEmail({ name, company, endsOn, appUrl: `${origin}/app/overview`, days: TRIAL_DAYS });
    const notice = trialStaffNotice({ name, email, company, endsOn, controlUrl: `${origin}/control` });
    // Mail problems never stop someone from starting their trial.
    await Promise.allSettled([
      email ? sendOnboardingEmail({ to: email, ...welcome }) : Promise.resolve(),
      sendMail({ from: process.env.ONBOARDING_FROM || ONBOARDING_FROM_DEFAULT, to: process.env.TRIAL_NOTIFY_TO || TRIAL_NOTIFY_DEFAULT, replyTo: email || undefined, ...notice }),
    ]);
  }
  redirect("/app/overview");
}
