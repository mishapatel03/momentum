import Link from "next/link";

import { cn } from "@/lib/utils";

import type { JobCounts } from "../queries";

export type JobView = "inbox" | "applied";

/** Inbox (saved, not applied yet) vs. Applied (the real applications, as a pipeline). */
export function JobTabs({ view, counts }: { view: JobView; counts: JobCounts | null }) {
  const tabs = [
    { view: "inbox", label: "Inbox", hint: "saved, not applied", count: counts?.inbox },
    { view: "applied", label: "Applied", hint: "your applications", count: counts?.applied },
  ] as const;

  return (
    <nav aria-label="Job lists" className="grid max-w-md grid-cols-2 gap-1 rounded-xl bg-muted p-1">
      {tabs.map((tab) => {
        const active = tab.view === view;
        return (
          <Link
            key={tab.view}
            href={tab.view === "inbox" ? "/jobs" : "/jobs?view=applied"}
            scroll={false}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex flex-col items-center rounded-lg px-3 py-2 text-sm transition-colors",
              active
                ? "bg-background font-semibold shadow-xs"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <span>
              {tab.label}
              {tab.count !== undefined && (
                <span className="ml-1.5 tabular-nums opacity-70">{tab.count}</span>
              )}
            </span>
            <span className="text-xs font-normal text-muted-foreground">{tab.hint}</span>
          </Link>
        );
      })}
    </nav>
  );
}
