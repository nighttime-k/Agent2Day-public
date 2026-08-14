import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import Link from "next/link";

import { DEFAULT_LANGUAGE, SITE_NAME } from "../lib/config/site";
import { buildSiteMetadata } from "../lib/seo/site-metadata";
import "./globals.css";

export const metadata: Metadata = buildSiteMetadata();

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#082c63",
  colorScheme: "light",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang={DEFAULT_LANGUAGE}>
      <body>
        <a className="skip-link" href="#main-content">
          ข้ามไปยังเนื้อหาหลัก
        </a>
        <div className="site-shell">
          <header className="site-header">
            <div className="shell-width header-inner">
              <Link className="brand" href="/" aria-label={`${SITE_NAME} หน้าหลัก`}>
                <img src="/logo.png" alt="" width="58" height="56" />
                <span>{SITE_NAME}</span>
              </Link>
              <nav className="site-nav" aria-label="เมนูหลัก">
                <Link href="/">หน้าหลัก</Link>
                <Link href="/deep-dive">Deep Dive</Link>
              </nav>
            </div>
          </header>
          <main id="main-content" className="shell-width main-content">
            {children}
          </main>
          <footer className="site-footer">
            <div className="shell-width">
              <p>© {new Date().getFullYear()} {SITE_NAME}</p>
              <p>ข่าวสาร AI และเทคโนโลยีสำหรับผู้อ่านไทย</p>
            </div>
          </footer>
        </div>
      </body>
    </html>
  );
}
