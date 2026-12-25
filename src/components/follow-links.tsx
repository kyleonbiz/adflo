"use client";

import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { catchUpWithAddress, replaceSearch } from "@/lib/url-filters";

/** Parameters that ask a page to open something once (a blank form, the upload box). */
const ONE_SHOT = ["new", "add", "fill", "upload", "scan"];
/** Parameters that describe what a list is showing, so they stay in the address bar. */
const LASTING = new Set(["q", "status", "sort", "category", "quick", "type", "filter", "done", "view", "group", "section", "issues"]);

/**
 * Makes a link to the page you are already on work. Pages read `?q=`, `?new=1` and the like when they open, and the router keeps
 * the page mounted when only the query string changes, so a search result, alert or Addy link to the current page would change
 * the address and nothing else. This starts the page afresh when a link changed the address, and leaves it alone when the page's
 * own filters did. It also clears one-time requests once they have been acted on, so the same link works a second time and a
 * refresh does not reopen the form.
 */
export function FollowLinks({ children }: { children: React.ReactNode }) {
  useSearchParams(); // render again whenever the query string changes
  const opened = useRef(false);
  const [visit, setVisit] = useState(0);

  // On every render, after the commit: the address bar then already holds the new address, so the page can read it. A plain
  // refresh of the data leaves the address alone, so it never restarts the page. It settles after one extra render, because
  // catching up makes the next check answer no.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const changed = catchUpWithAddress();
    if (opened.current && changed) setVisit((n) => n + 1);
    opened.current = true;
  });

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (!ONE_SHOT.some((k) => p.has(k))) return;
    for (const k of [...p.keys()]) if (!LASTING.has(k)) p.delete(k);
    replaceSearch(p.toString());
  }, [visit]);

  return <Fragment key={visit}>{children}</Fragment>;
}
