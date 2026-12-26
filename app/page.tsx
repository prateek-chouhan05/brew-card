import type { Metadata } from "next";
import { ABOUT, pageMeta } from "@/lib/meta";
import { RecipesHome } from "@/components/Welcome";

export const metadata: Metadata = pageMeta("/", undefined, ABOUT);

export default function RecipesPage() {
  return <RecipesHome />;
}
