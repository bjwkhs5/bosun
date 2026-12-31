"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

const links: { href: string; label: string; also?: string }[] = [
  { href: "/outreach/hub", label: "Hub" },
  { href: "/outreach/inbox", label: "Inbox" },
  { href: "/outreach/deals", label: "Deals" },
  { href: "/outreach/calendar", label: "Calendar" },
  { href: "/outreach/subscribers", label: "Contacts", also: "/outreach" },
  { href: "/outreach/media", label: "Cloud" },
  { href: "/outreach/projects", label: "Projects" },
  { href: "/outreach/profile", label: "Profile" },
  { href: "/outreach/discover", label: "Discover" },
  { href: "/outreach/new", label: "Add contact" },
  { href: "/outreach/review", label: "Review & Send" },
];

const never = () => () => {};

export default function OutreachNav() {
  const pathname = usePathname();
  const router = useRouter();
  // The phone is connected from the Mac, so signing out there by accident
  // would leave it stuck until it's plugged in again.
  const onPhone = useSyncExternalStore(never, () => !!window.BosunAndroid, () => false);

  async function signOut() {
    const supabase = createBrowserSupabaseClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <nav className="-mx-6 flex max-w-[100vw] items-center gap-1 overflow-x-auto px-6 text-sm whitespace-nowrap sm:mx-0 sm:flex-wrap sm:px-0">
      {links.map((link) => {
        const isActive =
          pathname.startsWith(link.href) || pathname === link.also;
        return (
          <Link
            key={link.href}
            href={link.href}
            className={`rounded-full px-3 py-1.5 transition-colors ${
              isActive
                ? "bg-accent text-accent-foreground"
                : "text-muted hover:bg-accent-soft hover:text-foreground"
            }`}
          >
            {link.label}
          </Link>
        );
      })}
      {!onPhone && (
        <button
          onClick={signOut}
          className="rounded-full px-3 py-1.5 text-muted transition-colors hover:bg-accent-soft hover:text-foreground"
        >
          Sign out
        </button>
      )}
    </nav>
  );
}
