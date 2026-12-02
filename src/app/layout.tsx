import type { Metadata, Viewport } from "next";
import { Manrope } from "next/font/google";
import "./globals.css";
import { AppProvider } from "@/lib/store";
import { Shell } from "@/components/Shell";

const sans = Manrope({ variable: "--font-sans-ui", subsets: ["latin", "cyrillic"], display: "swap" });

export const metadata: Metadata = {
  title: "SchoolOS — управление школой",
  description: "Единая система управления частной школой: ученики, турникеты, финансы, питание, коммуникации.",
};
// viewport-fit=cover — учёт «чёлки» и закруглённых углов; масштабирование пальцами не запрещаем (доступность).
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#ffffff" };

// Применяет сохранённую тему до первой отрисовки, чтобы не было вспышки цвета по умолчанию.
const themeScript = `try{var t=localStorage.getItem("schoolos:theme");if(t)document.documentElement.setAttribute("data-theme",t)}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" className={`${sans.variable} h-full`} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
      <body className="min-h-full">
        <AppProvider>
          <Shell>{children}</Shell>
        </AppProvider>
      </body>
    </html>
  );
}
