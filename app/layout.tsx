import type { Metadata, Viewport } from "next";
import "@fontsource-variable/archivo/wdth.css"; // weight and width axes: the greeting is set wide
import "./globals.css";
import { Providers } from "@/components/providers";
import { AppShell } from "@/components/AppShell";
import { InstallButton } from "@/components/Pwa";
import { Icon } from "@/components/Icon";
import { SITE, TAGLINE } from "@/lib/meta";
import { Analytics } from "@vercel/analytics/next";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: TAGLINE, template: "%s · Brew Card" },
  description:
    "Brew card for AeroPress, French press, V60, moka pot and instant: recipes matched to your bean's roast and flavour, grind settings for 16 grinders, and a phase-by-phase timer.",
  appleWebApp: { capable: true, title: "Brew Card", statusBarStyle: "default" },
  manifest: "/manifest.webmanifest",
  icons: { icon: [{ url: "/icon.svg", type: "image/svg+xml" }, { url: "/icon-192.png", sizes: "192x192", type: "image/png" }], apple: "/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#faf7f8",
  colorScheme: "light",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>
          <AppShell>
            {children}
            <footer className="site-foot">
              <InstallButton />
              <div className="src">
                <h2>Where the recipes come from</h2>
                <p>
                  AeroPress library recipes are credited to their authors and cited from{" "}
                  <a href="https://aeroprecipe.com/recipes" target="_blank" rel="noopener">aeroprecipe.com</a> (or aeropress.com), and each recipe links to
                  its original page. The steps are summarised in Brew Card&apos;s own words. The flavour tags and notes are my own.
                </p>
                <p>
                  Grinder settings are derived from <a href="https://brewmark.io/grinders" target="_blank" rel="noopener">brewmark.io</a>&apos;s published
                  charts. Clean &amp; Clear follows James Hoffmann&apos;s Ultimate AeroPress recipe, with water temperature set by your roast. The French
                  press and V60 One Cup methods follow James Hoffmann&apos;s published techniques, and the 4:6 Method follows Tetsu Kasuya&apos;s recipe as
                  Hario publishes it. Every setting is a starting point, not a rule.
                </p>
              </div>
              <div className="credit">
                <p className="credit-by">Built by <b>Prateek Chouhan</b></p>
                <p className="credit-links">
                  <a href="https://www.linkedin.com/in/prateek9144/" target="_blank" rel="noopener"><Icon name="linkedin" />LinkedIn</a>
                  <a href="https://buymeacoffee.com/prateek01" target="_blank" rel="noopener"><Icon name="cup" />Buy me a coffee</a>
                </p>
              </div>
            </footer>
          </AppShell>
        </Providers>
        <Analytics />
      </body>
    </html>
  );
}
