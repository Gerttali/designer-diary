"use client";

import { BookOpen, Folder, Menu, Target, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";

import type { Project } from "@/domain/models";
import { useRepositories } from "@/lib/storage/repository-context";

const primaryLinks = [
  { href: "/today", label: "Today", Icon: Target },
  { href: "/diary", label: "Diary", Icon: BookOpen },
  { href: "/projects", label: "Projects", Icon: Folder },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { projects } = useRepositories();
  const [activeProjects, setActiveProjects] = useState<Project[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    let active = true;
    projects.list().then((items) => active && setActiveProjects(items));
    return () => {
      active = false;
    };
  }, [projects]);

  const navigation = (
    <>
      <nav aria-label="Primary navigation" className="shell__nav">
        {primaryLinks.map(({ href, label, Icon }) => (
          <Link href={href} key={href} onClick={() => setMenuOpen(false)}>
            <Icon aria-hidden="true" size={17} />
            {label}
          </Link>
        ))}
      </nav>
      <div className="shell__projects">
        <p className="shell__label">Projects</p>
        {activeProjects.map((project) => (
          <Link
            href={`/projects/${project.id}`}
            key={project.id}
            onClick={() => setMenuOpen(false)}
          >
            <span className="project-dot" style={{ background: project.color }} />
            {project.name}
          </Link>
        ))}
      </div>
    </>
  );

  return (
    <div className="shell">
      <aside className="shell__sidebar">
        <Link className="wordmark" href="/today">
          <span aria-hidden="true">P</span>
          Designer Diary
        </Link>
        {navigation}
        <p className="shell__local-note">Saved locally in this browser</p>
      </aside>
      <header className="shell__mobile-header">
        <Link className="wordmark" href="/today">
          <span aria-hidden="true">P</span>
          Designer Diary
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
