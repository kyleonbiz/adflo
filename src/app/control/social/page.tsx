import type { Metadata } from "next";
import { SocialPage } from "@/components/control/social-page";
import { renderControlShell } from "@/lib/control/shell";
import { canEditClients } from "@/lib/control/types";
import { facebookConfigured } from "@/lib/facebook/graph";
import type { FacebookPost } from "@/lib/facebook/posts";

export const metadata: Metadata = { title: "Social posts · Control center" };
export const dynamic = "force-dynamic";

const SAMPLE: FacebookPost[] = [{
  id: "00000000-0000-0000-0000-000000000001", topic: "Sample topic", status: "draft", scheduled_for: null, facebook_post_id: null, error: null, published_at: null, created_at: "2026-12-23T12:00:00Z", slot: "2027-01-04", card: { shot: "licenses" },
  body: "Sample draft: a license that expires on a date only you remember is a license that gets missed. Keep every expiry date in one list and start renewals 60 days out.",
}];

export default function SocialRoute() {
  return renderControlShell("/control/social", async (ctx) => {
    if (ctx.mode === "preview") return <SocialPage posts={SAMPLE} canEdit={false} connected={false} sample />;
    const { data } = await ctx.supabase.from("facebook_posts").select("id, topic, body, status, scheduled_for, facebook_post_id, error, created_at, published_at, slot, card").order("created_at", { ascending: false }).limit(50);
    return <SocialPage posts={(data ?? []) as FacebookPost[]} canEdit={canEditClients(ctx.staff.role)} isOwner={ctx.staff.role === "owner"} connected={facebookConfigured()} />;
  });
}
