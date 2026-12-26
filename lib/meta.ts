import type { Metadata } from "next";

export const SITE = "https://brew-card.vercel.app";
export const TAGLINE = "Brew Card: better coffee from the brewer you already own";
export const ABOUT =
  "Recipes matched to your beans, the grind setting for your grinder and a timer for every step. AeroPress, French press, V60, moka pot and instant. Free, no sign-up.";

/** Search and share tags for one page. Every page carries the preview image, so a shared link always shows a card. */
export function pageMeta(path: string, title: string | undefined, description: string): Metadata {
  const social = title ? `${title} · Brew Card` : TAGLINE;
  const image = { url: "/og.png", width: 1200, height: 630, alt: "Brew Card: a cutaway mug of coffee beside the words Better coffee from the brewer you already own" };
  return {
    ...(title ? { title } : {}),
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", siteName: "Brew Card", locale: "en_IN", url: path, title: social, description, images: [image] },
    twitter: { card: "summary_large_image", title: social, description, images: [image] },
  };
}
