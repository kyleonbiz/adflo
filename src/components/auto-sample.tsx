"use client";

import { useEffect } from "react";
import { todayLocal } from "@/lib/dates";
import { autoLoadSample } from "@/lib/samples/storage";

/** In the browser-only preview, a first-time visitor's workspace opens with the contractor sample (see `autoLoadSample`). */
export function AutoSample() {
  useEffect(() => { autoLoadSample(todayLocal()); }, []);
  return null;
}
