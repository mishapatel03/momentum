import type { Metadata } from "next";
import { Suspense } from "react";

import { PageHeader } from "@/components/page-header";
import { parseSharedJob } from "@/domain/share";
import { ShareForm } from "@/features/jobs/components/share-form";

export const metadata: Metadata = {
  title: "Save job · Momentum",
};

/** Opened by Android's share sheet ("Share → Momentum"), see the share_target in manifest.ts. */
export default function SharePage({ searchParams }: PageProps<"/share">) {
  return (
    <div className="flex max-w-lg flex-col gap-6">
      <PageHeader title="Save job" description="Check the details, then save it to your inbox." />
      <Suspense
        fallback={<p className="text-sm text-muted-foreground">Reading the shared link…</p>}
      >
        <ShareLoader searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function ShareLoader({
  searchParams,
}: {
  searchParams: PageProps<"/share">["searchParams"];
}) {
  const params = await searchParams;
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const shared = parseSharedJob({
    title: first(params.title),
    text: first(params.text),
    url: first(params.url),
  });
  return <ShareForm shared={shared} />;
}
