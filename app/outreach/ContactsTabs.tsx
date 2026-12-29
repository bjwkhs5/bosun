import Link from "next/link";

const TABS = [
  { id: "letter", href: "/outreach/subscribers", label: "Email letter" },
  { id: "pitches", href: "/outreach", label: "Brands and agents" },
] as const;

export default function ContactsTabs({ current }: { current: (typeof TABS)[number]["id"] }) {
  return (
    <div className="mb-6 flex flex-col gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">Contacts</h1>
      <nav aria-label="Contact lists" className="flex gap-2">
        {TABS.map((tab) => (
          <Link
            key={tab.id}
            href={tab.href}
            aria-current={tab.id === current ? "page" : undefined}
            className={`flex min-h-10 items-center rounded-full border px-4 text-sm ${
              tab.id === current
                ? "border-accent bg-accent text-accent-foreground"
                : "border-card-border text-muted hover:border-accent"
            }`}
          >
            {tab.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
