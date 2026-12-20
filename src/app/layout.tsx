import { APP_NAME } from "@/lib/institution";
import "@fontsource-variable/figtree";
import "@fontsource-variable/fraunces";
import type { Metadata } from "next";
import { ToastProvider } from "@/components/toast";
import "./globals.css";

export const metadata: Metadata = { title: APP_NAME, description: "Issue and verify certificates" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
