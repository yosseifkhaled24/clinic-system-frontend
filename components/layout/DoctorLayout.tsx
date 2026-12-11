"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useLanguage } from "@/context/LanguageContext";
import { useRouter, usePathname } from "next/navigation";
import { Menu, X, Home } from "lucide-react";
import { DoctorSidebar } from "@/components/layout/DoctorSidebar";
import { useAuth } from "@/context/AuthContext";

type DoctorLayoutProps = {
  title: string;
  description?: string;
  children: React.ReactNode;
};

/**
 * Phase 1/2 — the shell of every `/doctor` screen.
 *
 * Mirrors the admin `DashboardLayout` (same responsive grid, mobile
 * drawer and card surface) so the design stays identical, but the guard
 * is role-aware for doctors:
 *
 *  - guest      -> /login;
 *  - admin/patient -> redirected away (admin keeps /dashboard);
 *  - a doctor account whose Doctor record is NOT linked yet gets an
 *    explanatory screen instead of pages that could only 403 — the
 *    backend `doctor` middleware requires the link for every clinical
 *    endpoint, so there is nothing to render until an operator links
 *    the account with `app:doctor`.
 */
export function DoctorLayout({ title, description, children }: DoctorLayoutProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isLoading, logout } = useAuth();
  const { language } = useLanguage();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Close sidebar on route change (mobile)
  useEffect(() => {
    setSidebarOpen(false);
  }, [pathname]);

  // Close sidebar on resize to desktop
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 1024) setSidebarOpen(false);
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    if (isLoading) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    if (user.role !== "doctor") {
      router.replace(user.role === "admin" ? "/dashboard" : "/");
    }
  }, [isLoading, router, user]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100">
        <div className="flex flex-col items-center gap-4">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-sky-600 border-t-transparent" />
          <p className="text-sm font-medium text-slate-500">Loading...</p>
        </div>
      </div>
    );
  }

  if (!user || user.role !== "doctor") {
    return null;
  }

  // Unlinked account: explain the state instead of rendering clinical
  // pages the backend must refuse (403 on every doctor-scoped route).
  if (!user.doctor) {
    return (
      <div dir={language === "ar" ? "rtl" : "ltr"} className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
        <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-xl">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-2xl">
            ⚠
          </div>
          <h1 className="mt-5 text-xl font-bold text-slate-900">
            Doctor profile not linked
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-500">
            Your account has the doctor role, but it is not linked to a
            doctor record in the clinic directory yet. A clinic
            administrator must link your account before appointments and
            private notes become available.
          </p>
          <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
            <Link
              href="/"
              className="rounded-2xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              Back to website
            </Link>
            <button
              onClick={() => void logout()}
              className="rounded-2xl border border-red-200 px-5 py-3 text-sm font-semibold text-red-600 transition hover:bg-red-50"
            >
              Logout
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div dir={language === "ar" ? "rtl" : "ltr"} className="min-h-screen bg-slate-100">

      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Mobile sidebar drawer */}
      <div
        className={`fixed inset-y-0 left-0 z-50 w-72 transform transition-transform duration-300 ease-in-out lg:hidden ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="relative h-full overflow-y-auto">
          <button
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
            className="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-slate-200 text-slate-600 hover:bg-slate-300"
          >
            <X size={16} />
          </button>
          <DoctorSidebar />
        </div>
      </div>

      <div className="mx-auto max-w-[1800px] px-4 py-4 sm:px-6 sm:py-6">
        <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-[280px_1fr]">

          {/* Desktop sidebar */}
          <div className="hidden lg:block">
            <DoctorSidebar />
          </div>

          <div className="flex flex-col gap-4 sm:gap-6">

            {/* Mobile top bar with hamburger */}
            <div className="flex items-center gap-3 lg:hidden">
              <button
                onClick={() => setSidebarOpen(true)}
                aria-label="Open sidebar"
                className="flex h-10 w-10 items-center justify-center rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:bg-slate-100"
              >
                <Menu size={20} />
              </button>
              <div className="flex-1">
                <DoctorHeader title={title} description={description} />
              </div>
            </div>

            {/* Desktop top bar */}
            <div className="hidden lg:block">
              <DoctorHeader title={title} description={description} />
            </div>

            <main className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:rounded-3xl sm:p-6 lg:p-8">
              {children}
            </main>

          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * The panel header: page title + linked doctor identity (the backend's
 * `doctor` key on the authenticated user), with the same home/language
 * controls the admin dashboard navbar carries.
 */
function DoctorHeader({ title, description }: { title: string; description?: string }) {
  const { user } = useAuth();
  const { language, toggleLanguage } = useLanguage();

  return (
    <header className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm sm:rounded-3xl sm:px-6 sm:py-4">
      <div className="min-w-0">
        <h1 className="truncate text-lg font-bold text-slate-900 sm:text-2xl">
          {title}
        </h1>
        <p className="truncate text-xs text-slate-500 sm:text-sm">
          {description || user?.doctor?.name || user?.name || "Doctor"}
        </p>
      </div>

      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <Link
          href="/"
          className="flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 sm:px-4 sm:py-2.5 sm:text-sm"
        >
          <Home size={16} />
          <span className="hidden sm:inline">Home</span>
        </Link>

        <button
          onClick={toggleLanguage}
          aria-label="Toggle language"
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold transition hover:bg-slate-100 sm:py-2.5 sm:text-sm"
        >
          {language === "ar" ? "EN" : "عربي"}
        </button>

        <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-2 py-1.5 sm:gap-3 sm:px-4 sm:py-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-sky-500 to-blue-700 text-sm font-bold text-white sm:h-10 sm:w-10">
            {user?.name?.charAt(0).toUpperCase() || "D"}
          </div>
          <div className="hidden lg:block">
            <p className="text-sm font-semibold text-slate-900">
              {user?.doctor?.name || user?.name || "Doctor"}
            </p>
            <p className="truncate text-xs text-slate-500">
              {user?.doctor?.specialty || "Doctor"}
            </p>
          </div>
        </div>
      </div>
    </header>
  );
}
