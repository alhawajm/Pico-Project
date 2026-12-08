"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Locale } from "@wathiqa/shared-types";
import { useAdminSession } from "./admin-auth-gate";
import type { AdminPermission } from "../lib/permissions";

type NavigationItem = {
  href: string;
  label: string;
  shortLabel: string;
  permission?: AdminPermission;
};

export function AdminNavigation({
  items,
  label
}: {
  items: NavigationItem[];
  label: string;
}) {
  const pathname = usePathname();
  const { can } = useAdminSession();
  const visibleItems = items.filter((item) => !item.permission || can(item.permission));

  return (
    <nav className="admin-nav" aria-label={label}>
      {visibleItems.map((item) => {
        const isRoot = item.href.split("/").filter(Boolean).length === 1;
        const isActive = isRoot ? pathname === item.href : pathname.startsWith(item.href);

        return (
          <Link className={isActive ? "active" : undefined} href={item.href} key={item.href}>
            <span className="admin-nav-mark" aria-hidden="true">{item.shortLabel}</span>
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

export function AdminLanguageLink({ locale }: { locale: Locale }) {
  const pathname = usePathname();
  const alternateLocale = locale === "ar" ? "en" : "ar";
  const segments = pathname.split("/");
  segments[1] = alternateLocale;

  return (
    <Link className="admin-language-link" href={segments.join("/") || `/${alternateLocale}`}>
      <span>{locale === "ar" ? "English" : "العربية"}</span>
      <b aria-hidden="true">A</b>
    </Link>
  );
}
