"use client";

import Image from "next/image";
import { createContext, useContext, useState } from "react";

export type HeroAudienceId = "contractors" | "property";

const Ctx = createContext<{ audience: HeroAudienceId; setAudience: (a: HeroAudienceId) => void }>({ audience: "contractors", setAudience: () => {} });

/** Shares which audience tab (Contractors or Property managers) is chosen, so the hero picture follows the screenshots. */
export function HeroAudienceProvider({ children }: { children: React.ReactNode }) {
  const [audience, setAudience] = useState<HeroAudienceId>("contractors");
  return <Ctx.Provider value={{ audience, setAudience }}>{children}</Ctx.Provider>;
}

export const useHeroAudience = () => useContext(Ctx);

const PICTURES = {
  contractors: { src: "/platform/contractors.png", w: 817, h: 304, alt: "A smiling contractor standing beside a work van, next to a Contractors panel" },
  property: { src: "/platform/property-manager.png", w: 841, h: 304, alt: "A property manager in front of an apartment building, next to a Property Manager panel" },
} as const;

export function HeroPicture() {
  const { audience } = useHeroAudience();
  const p = PICTURES[audience];
  return <Image key={audience} src={p.src} alt={p.alt} width={p.w} height={p.h} priority sizes="(min-width: 1024px) 40vw, 100vw" className="mx-auto mb-6 aspect-[2.7/1] w-full max-w-xl rounded-2xl border border-white/15 object-cover lg:mx-0" />;
}

const EYEBROWS = {
  contractors: "For contractors and skilled trades, tailored to your trade",
  property: "For property managers, tailored to your properties",
} as const;

export function HeroEyebrow() {
  const { audience } = useHeroAudience();
  return <p className="text-sm font-medium text-white/70">{EYEBROWS[audience]}</p>;
}
