import Link from "next/link";

/** A slim bar across the top of the app during a free trial: days left, and the way to keep going. */
export function TrialBanner({ daysLeft, endsOn }: { daysLeft: number; endsOn: string }) {
  return (
    <div role="status" className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card px-4 py-2.5 shadow-panel text-sm">
      <p>
        <span className="font-semibold">Free trial:</span> {daysLeft <= 1 ? "last day" : `${daysLeft} days left`} (ends {endsOn}). You are looking at sample data. Subscribe to set up your own workspace.
      </p>
      <Link href="/trial/continue" className="rounded-md bg-primary px-4 py-1.5 font-medium text-white shadow-sm hover:bg-[#1757c2]">Continue for $99/month</Link>
    </div>
  );
}

/** The bar for a workspace trial that is still running: the owner's records are theirs to keep when they subscribe. */
export function WorkspaceTrialBanner({ daysLeft, endsOn }: { daysLeft: number; endsOn: string }) {
  return (
    <div role="status" className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card px-4 py-2.5 shadow-panel text-sm">
      <p>
        <span className="font-semibold">Free trial:</span> {daysLeft <= 1 ? "last day" : `${daysLeft} days left`} (ends {endsOn}). Subscribe any time to keep your records.
      </p>
      <Link href="/trial/continue" className="rounded-md bg-primary px-4 py-1.5 font-medium text-white shadow-sm hover:bg-[#1757c2]">Continue for $99/month</Link>
    </div>
  );
}

/** Shown on every page once a workspace trial has ended: read and download only, until the owner subscribes or closes it. */
export function WorkspaceTrialEndedBanner() {
  return (
    <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
      <p>
        <span className="font-semibold">Your free trial has ended.</span> Your records are read-only. You can still view and download them. Subscribe to keep working, or close the account.
      </p>
      <Link href="/trial/continue" className="rounded-md bg-primary px-4 py-1.5 font-medium text-white shadow-sm hover:bg-[#1757c2]">Subscribe or close</Link>
    </div>
  );
}
