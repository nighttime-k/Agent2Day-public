import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { format } from "date-fns";
import { th } from "date-fns/locale";
import {
  FileText,
  Link2,
  LogOut,
  Radio,
  Sparkles,
  SquarePen,
  Cpu,
  ChevronRight,
  Megaphone,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useAdminAuth } from "@/hooks/use-admin-auth";
import ManualRssFetcher from "./ManualRssFetcher";
import AiPlayground from "./AiPlayground";
import DraftCms from "./DraftCms";
import NewsManagement from "./NewsManagement";
import AffiliateManagement from "./AffiliateManagement";
import AdsManagement from "./AdsManagement";

const NAV_ITEMS = [
  { value: "rss", label: "RSS Fetcher", icon: Radio, description: "ดึงข่าวจาก feeds" },
  { value: "playground", label: "AI Playground", icon: Sparkles, description: "ทดสอบ AI models" },
  { value: "news", label: "News Management", icon: FileText, description: "จัดการข่าวสาร" },
  { value: "draft", label: "Draft CMS", icon: SquarePen, description: "เผยแพร่บทความ" },
  { value: "affiliate", label: "Affiliate", icon: Link2, description: "จัดการ affiliate links" },
  { value: "ads", label: "Ads Management", icon: Megaphone, description: "จัดการโฆษณาและยอดคลิก" },
] as const;

function getSection(location: string) {
  if (location.includes("/playground")) return "playground";
  if (location.includes("/draft")) return "draft";
  if (location.includes("/news")) return "news";
  if (location.includes("/affiliate")) return "affiliate";
  if (location.includes("/ads")) return "ads";
  return "rss";
}

export default function AdminDashboard() {
  const [location, setLocation] = useLocation() as [string, (to: string, options?: any) => void];
  const {
    isAuthReady,
    isAuthenticated,
    authEmail,
    setAuthEmail,
    authPassword,
    setAuthPassword,
    authError,
    isSigningIn,
    handleEmailSignIn,
    handleGoogleSignIn,
    handleSignOut,
    authenticatedFetch,
  } = useAdminAuth();
  const section = getSection(location);

  if (!isAuthReady) {
    return (
      <div className="min-h-screen admin-bg flex items-center justify-center">
        <div className="flex items-center gap-3">
          <div className="h-5 w-5 rounded-full border-2 border-emerald-500 border-t-transparent animate-spin" />
          <span className="text-sm text-slate-400">กำลังตรวจสอบสิทธิ์...</span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen admin-bg flex items-center justify-center p-4">
        <div className="w-full max-w-sm">
          {/* Logo / Brand */}
          <div className="text-center mb-8">
            <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-lg border border-slate-200 bg-white">
              <Cpu className="h-6 w-6 text-slate-700" />
            </div>
            <h1 className="text-2xl font-bold text-white tracking-tight">Agent2Day</h1>
            <p className="text-sm text-slate-400 mt-1">Editorial Workspace</p>
          </div>

          {/* Login Card */}
          <Card className="admin-card border-slate-800">
            <CardHeader className="pb-4">
              <CardTitle className="text-base font-semibold text-white">เข้าสู่ระบบ</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={handleEmailSignIn} className="space-y-3">
                <label htmlFor="admin-email" className="sr-only">อีเมลผู้ดูแล</label>
                <Input
                  id="admin-email"
                  type="email"
                  placeholder="อีเมลผู้ดูแล"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  className="admin-input"
                />
                <label htmlFor="admin-password" className="sr-only">รหัสผ่าน</label>
                <Input
                  id="admin-password"
                  type="password"
                  placeholder="รหัสผ่าน"
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  className="admin-input"
                />
                {authError ? (
                  <div className="text-sm text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
                    {authError}
                  </div>
                ) : null}
                <Button type="submit" className="w-full admin-btn-primary" disabled={isSigningIn}>
                  {isSigningIn ? (
                    <span className="flex items-center gap-2">
                      <div className="h-4 w-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                      กำลังเข้าสู่ระบบ...
                    </span>
                  ) : "เข้าสู่ระบบ"}
                </Button>
              </form>

              <div className="relative">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-slate-800" />
                </div>
                <div className="relative flex justify-center text-xs">
                  <span className="bg-slate-900 px-2 text-slate-500">หรือ</span>
                </div>
              </div>

              <Button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isSigningIn}
                className="w-full border border-slate-300 bg-white font-medium text-slate-900 hover:bg-slate-50"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4 mr-2" aria-hidden="true">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                </svg>
                เข้าสู่ระบบด้วย Google
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  const activeNav = NAV_ITEMS.find((n) => n.value === section);

  return (
    <div className="min-h-screen admin-bg flex">
      {/* Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 flex-col border-r border-slate-200 bg-white lg:flex">
        {/* Brand */}
        <div className="flex items-center gap-3 px-5 py-5 border-b border-slate-800/60">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900">
            <Cpu className="h-5 w-5 text-white" />
          </div>
          <div>
            <div className="text-sm font-semibold text-white leading-tight">Agent2Day</div>
            <div className="text-xs text-slate-500">Editorial</div>
          </div>
        </div>

        {/* Nav items */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = section === item.value;
            return (
              <button
                key={item.value}
                onClick={() => setLocation(`/admin/${item.value}`)}
                className={`group flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors duration-150 ${isActive
                  ? "bg-slate-100 text-slate-950"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-950"
                  }`}
                aria-current={isActive ? "page" : undefined}
              >
                <Icon className={`h-4 w-4 shrink-0 ${isActive ? "text-slate-900" : "text-slate-500 group-hover:text-slate-700"}`} />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium">{item.label}</div>
                  <div className="text-[10px] text-slate-600 truncate">{item.description}</div>
                </div>
                {isActive && <ChevronRight className="h-3 w-3 shrink-0 text-slate-500" />}
              </button>
            );
          })}
        </nav>

        {/* Sign out */}
        <div className="px-3 py-4 border-t border-slate-800/60">
          <button
            onClick={handleSignOut}
            className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2.5 text-slate-500 transition-colors duration-150 hover:bg-slate-100 hover:text-red-700"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span className="text-xs font-medium">ออกจากระบบ</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 lg:ml-64 flex flex-col min-h-screen">
        {/* Top bar */}
        <header className="sticky top-0 z-10 border-b border-slate-200 bg-white">
          <div className="flex items-center justify-between px-4 lg:px-6 h-14">
            {/* Mobile brand + section title */}
            <div className="flex items-center gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-md bg-slate-900 lg:hidden">
                <Cpu className="h-4 w-4 text-white" />
              </div>
              <div>
                <h1 className="text-sm font-semibold text-white">
                  {activeNav?.label ?? "Editorial Workspace"}
                </h1>
                <p className="text-[11px] text-slate-500 hidden sm:block">{activeNav?.description}</p>
              </div>
            </div>

            {/* Mobile nav tabs */}
            <nav
              className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-7 gap-1 border-t border-slate-200 bg-white px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:hidden"
              aria-label="เมนูผู้ดูแลระบบบนมือถือ"
            >
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = section === item.value;
                return (
                  <button
                    key={item.value}
                    onClick={() => setLocation(`/admin/${item.value}`)}
                    className={`flex min-h-11 min-w-11 items-center justify-center rounded-md transition-colors duration-150 ${isActive
                      ? "bg-slate-100 text-slate-950"
                      : "text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                      }`}
                    aria-label={item.label}
                    aria-current={isActive ? "page" : undefined}
                  >
                    <Icon className="h-4 w-4" />
                  </button>
                );
              })}
              <button
                onClick={handleSignOut}
                className="flex min-h-11 min-w-11 items-center justify-center rounded-md text-slate-500 transition-colors duration-150 hover:bg-slate-100 hover:text-red-700"
                aria-label="ออกจากระบบ"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </nav>

            {/* Desktop: Bot status badge */}
            <div className="hidden lg:flex items-center gap-2">
              <div className="flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-1">
                <div className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                <span className="text-xs font-medium text-slate-600">Online</span>
              </div>
            </div>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 p-4 pb-24 lg:p-6">
          {section === "playground" ? <AiPlayground authenticatedFetch={authenticatedFetch} /> : null}
          {section === "news" ? <NewsManagement authenticatedFetch={authenticatedFetch} /> : null}
          {section === "rss" ? <ManualRssFetcher authenticatedFetch={authenticatedFetch} /> : null}
          {section === "draft" ? <DraftCms authenticatedFetch={authenticatedFetch} /> : null}
          {section === "affiliate" ? <AffiliateManagement authenticatedFetch={authenticatedFetch} /> : null}
          {section === "ads" ? <AdsManagement authenticatedFetch={authenticatedFetch} /> : null}
        </main>
      </div>
    </div>
  );
}
