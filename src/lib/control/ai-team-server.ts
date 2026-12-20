import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadBillingInvoices, loadClients, loadPlans } from "./data";
import { summarizeSales } from "./sales";
import { AGENT_IDS, PRIORITIES, STATUSES, type AgentId, type Assignment, type AssignmentStatus, type BusinessSnapshot, type Priority } from "./ai-team";

export const ASSIGNMENT_COLUMNS = "id, agent, title, brief, due_on, priority, status, requested_by, outcome, created_at, updated_at";

interface Row { id: string; agent: string; title: string; brief: string; due_on: string | null; priority: string; status: string; requested_by: string; outcome: string; created_at: string; updated_at: string }

export const toAssignment = (r: Row): Assignment => ({
  id: r.id,
  agent: (AGENT_IDS as readonly string[]).includes(r.agent) ? (r.agent as AgentId) : "operations",
  title: r.title, brief: r.brief, dueOn: r.due_on,
  priority: (PRIORITIES as readonly string[]).includes(r.priority) ? (r.priority as Priority) : "normal",
  status: (STATUSES as readonly string[]).includes(r.status) ? (r.status as AssignmentStatus) : "todo",
  from: r.requested_by === "kyle" || (AGENT_IDS as readonly string[]).includes(r.requested_by) ? (r.requested_by as Assignment["from"]) : "kyle",
  outcome: r.outcome, createdAt: r.created_at, updatedAt: r.updated_at,
});

/** The board, or why it could not be read. The code is Postgres's own (for example 42P01 when the table is missing), safe to show the Owner. */
export async function loadBoard(supabase: SupabaseClient): Promise<{ items: Assignment[]; problem: string | null }> {
  const { data, error } = await supabase.from("ai_team_assignments").select(ASSIGNMENT_COLUMNS).order("created_at", { ascending: false }).limit(500);
  if (error) return { items: [], problem: `${error.code ?? "unknown"}: ${error.message}`.slice(0, 200) };
  return { items: (data as Row[]).map(toAssignment), problem: null };
}

export async function loadAssignments(supabase: SupabaseClient): Promise<Assignment[]> {
  return (await loadBoard(supabase)).items;
}

/** The figures the agents see: counts and dollars from the same calculation as Sales & revenue. No client names or contact details. */
export async function loadSnapshot(supabase: SupabaseClient, today: string): Promise<BusinessSnapshot | null> {
  try {
    const [clients, plans, invoices] = await Promise.all([loadClients(supabase), loadPlans(supabase), loadBillingInvoices(supabase)]);
    return snapshotOf(summarizeSales(clients, plans, invoices, today), today, true);
  } catch {
    return null;
  }
}

function snapshotOf(s: ReturnType<typeof summarizeSales>, asOf: string, live: boolean): BusinessSnapshot {
  return {
    asOf, live, mrrCents: s.mrrCents, goalCents: s.goalCents, activeClients: s.activeClients, trialClients: s.trialClients, avgCents: s.avgCents,
    clientsToGoal: s.clientsToGoal, addedThisMonth: s.addedThisMonth, seatsSold: s.seatsSold, trialPotentialCents: s.trialPotentialCents,
    collectedThisMonthCents: s.collectedThisMonthCents, outstandingCents: s.outstandingCents,
  };
}

/** A database error as one short line for the Owner: Postgres's code and message. These routes are Owner-only and the text names no data. */
export const dbProblem = (e: { code?: string; message?: string }): string => `${e.code ?? "unknown"}: ${e.message ?? ""}`.slice(0, 200);
