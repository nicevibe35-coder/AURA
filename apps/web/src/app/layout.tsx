import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AURA",
  description: "Algorithmic trading research platform. Research, backtesting and paper trading only.",
};

// Runs before the page paints so there is no light-to-dark flash on reload.
const themeScript = `
try {
  var saved = localStorage.getItem("aura-theme") || "light";
  var dark = saved === "dark" || (saved === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document.documentElement.dataset.density = localStorage.getItem("aura-density") || "comfortable";
  document.documentElement.dataset.motion = localStorage.getItem("aura-motion") || "full";
} catch (e) {}
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
