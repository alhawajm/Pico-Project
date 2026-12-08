import { notFound } from "next/navigation";
import styles from "./showcase.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Project Showcase | Documenting National Resilience", robots: { index: false, follow: false } };

export default function ShowcasePage() {
  if (process.env.SHOWCASE_ENABLED !== "1") notFound();
  const museum = process.env.NEXT_PUBLIC_MUSEUM_BASE_URL;
  const admin = process.env.SHOWCASE_ADMIN_URL;
  if (!museum || !admin) notFound();
  const expiry = Date.parse(process.env.SHOWCASE_EXPIRES_AT ?? "");
  const reviewThrough = Number.isFinite(expiry)
    ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Bahrain" }).format(new Date(expiry - 1))
    : null;
  return (
    <main className={styles.page}>
      <header className={styles.brand}>
        <img src="/images/committee-documenting-national-resilience-logo.png" alt="Committee for Documenting National Resilience" width="600" height="110" />
      </header>
      <section className={styles.content}>
        <h1>Documenting National Resilience</h1>
        <p className={styles.subtitle}>Management showcase</p>
        <nav className={styles.links} aria-label="Project experiences">
          <section><h2>Main website</h2><div><a href="/ar" lang="ar" dir="rtl">العربية</a><a href="/en">English</a></div></section>
          <section><h2>Museum</h2><div><a href={`${museum}/ar/console`} lang="ar" dir="rtl">لوحة التحكم</a><a href={`${museum}/en/console`}>Console</a><a href={`${museum}/en`}>Three-screen preview</a></div></section>
          <section><h2>Administration</h2><div><a href={`${admin}/ar`} lang="ar" dir="rtl">دخول الإدارة</a><a href={`${admin}/en`}>Admin sign in</a></div></section>
        </nav>
        {reviewThrough ? <footer className={styles.footer}>Review access through {reviewThrough}</footer> : null}
      </section>
    </main>
  );
}
