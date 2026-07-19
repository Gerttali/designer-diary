"use client";

import { BookOpen, Home, Menu, PenLine, X } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";

const primaryLinks = [
  { href: "/", label: "Home", Icon: Home },
  { href: "/new", label: "New entry", Icon: PenLine },
  { href: "/diary", label: "Diary", Icon: BookOpen },
];

export function AppShell({ children }: { children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);

  const navigation = (
    <nav aria-label="Primary navigation" className="shell__nav">
      {primaryLinks.map(({ href, label, Icon }) => (
        <Link href={href} key={href} onClick={() => setMenuOpen(false)}>
          <Icon aria-hidden="true" size={17} />
          {label}
        </Link>
      ))}
    </nav>
  );

  return (
    <div className="shell">
      <aside className="shell__sidebar">
        <Link className="wordmark" href="/">
          <span aria-hidden="true">D</span>
          Dev Diary
        </Link>
        {navigation}
        <p className="shell__local-note">Saved on disk in this project</p>
      </aside>
      <header className="shell__mobile-header">
        <Link className="wordmark" href="/">
          <span aria-hidden="true">D</span>
          Dev Diary
        </Link>
        <button
          aria-expanded={menuOpen}
          aria-label={menuOpen ? "Close navigation" : "Open navigation"}
          onClick={() => setMenuOpen((value) => !value)}
          type="button"
        >
          {menuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
        </button>
        {menuOpen ? <div className="shell__mobile-menu">{navigation}</div> : null}
      </header>
      <div className="shell__content">{children}</div>
    </div>
  );
}
