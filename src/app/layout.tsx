import "./globals.css";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { APP_NAME } from "@/lib/constants";
import { currentUser } from "@/lib/auth";
import { recordVisit } from "@/lib/visits";
import VisitPing from "@/components/VisitPing";
import ThemeToggle from "@/components/ThemeToggle";
import AnonClaim from "@/components/AnonClaim";

export const metadata: Metadata = { title: { default: APP_NAME, template: `%s · ${APP_NAME}` }, description: "A living AI skills test, 5-minute lessons and a use-case library for engineers." };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: [{ media: "(prefers-color-scheme: dark)", color: "#121212" }, { color: "#f7f7f5" }] };

const themeScript = `try{var t=localStorage.getItem('theme');if(t)document.documentElement.dataset.theme=t}catch(e){}`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  if (user) recordVisit(user);
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
      <body>
        <header className="header">
          <div className="header-inner">
            <Link href="/" className="brand">{APP_NAME}</Link>
            <nav className="nav" aria-label="Main">
              <Link href="/test">Test</Link>
              <Link href="/plan">Plan</Link>
              <Link href="/progress">Progress</Link>
              <Link href="/library">Use cases</Link>
              <Link href="/whats-new">What changed</Link>
              {user ? <Link href="/profile">Profile</Link> : <Link href="/signin">Sign in</Link>}
              {user?.is_admin ? <Link href="/admin">Admin</Link> : null}
            </nav>
            <ThemeToggle />
          </div>
        </header>
        <main>{children}</main>
        <footer className="footer">
          {APP_NAME} is free. We never sell your data. <Link href="/privacy">Privacy</Link>
        </footer>
        <AnonClaim signedIn={!!user} needsOnboarding={!!user && !user.onboarded} />
        {user ? <VisitPing /> : null}
      </body>
    </html>
  );
}
