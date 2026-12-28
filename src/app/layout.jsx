// Outer frame of every page: page title, global styles and providers

import "./globals.css";
import Providers from "./providers";

export const metadata = {
  title: "FYP Portal · AI-Powered FYP Management System",
  description: "AI-powered final year project management: supervision, originality checks, risk alerts, an FYP assistant, tracking and evaluation in one place.",
};

export const viewport = { themeColor: "#12392D" };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
