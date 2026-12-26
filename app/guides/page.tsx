import type { Metadata } from "next";
import { pageMeta } from "@/lib/meta";
import { Guides } from "@/components/Guides";

export const metadata: Metadata = pageMeta("/guides/", "Guides",
  "Bean flavours, roast and water temperature, grind settings for your grinder, milk and foam without a machine, and how to fix a cup that tastes off.");

export default function GuidesPage() {
  return <Guides />;
}
