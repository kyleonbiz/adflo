"use client";

import { useState } from "react";
import { DocumentManagementPage } from "@/components/dms/document-management-page";
import { FollowLinks } from "@/components/follow-links";
import { createLocalApi } from "@/lib/dms/client/local-api";

/** Preview: the real UI and service running on an empty in-browser workspace. */
/** `embedded` (the default) is the landing page's copy, under that page's own h1. The /app preview is the page itself, so it passes `embedded={false}` and its heading is the h1. */
export function DemoWorkspace({ startUpload, initialSearch, embedded = true }: { startUpload?: boolean; initialSearch?: string; embedded?: boolean }) {
  const [api] = useState(createLocalApi);
  const page = <DocumentManagementPage embedded={embedded} api={api} startUpload={startUpload} initialSearch={initialSearch} />;
  // The api stays outside, so files added in the preview survive a link back to this page.
  return embedded ? page : <FollowLinks>{page}</FollowLinks>;
}
