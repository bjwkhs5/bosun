const PROJECTS = [
  {
    name: "Claude Code",
    href: "https://claude.ai/code",
    about: "Ask Claude to change your projects from here",
  },
  { name: "GitHub", href: "https://github.com", about: "Code and pull requests" },
  { name: "Vercel", href: "https://vercel.com/dashboard", about: "Websites and deployments" },
  { name: "Porkbun", href: "https://porkbun.com/account/domainsSpeedy", about: "Domains and DNS" },
  { name: "Supabase", href: "https://supabase.com/dashboard", about: "Databases" },
];

export default function ProjectsPage() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">Projects</h1>
      <ul className="divide-y divide-card-border rounded-lg border border-card-border bg-card">
        {PROJECTS.map((p) => (
          <li key={p.name}>
            <a
              href={p.href}
              className="flex min-h-14 items-center justify-between gap-3 p-4 hover:text-accent"
            >
              <span>
                <span className="block font-medium">{p.name}</span>
                <span className="block text-sm text-muted">{p.about}</span>
              </span>
              <span aria-hidden className="text-muted">↗</span>
            </a>
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted">
        These open in your browser, where you sign in. Bosun never sees those passwords.
      </p>
    </div>
  );
}
