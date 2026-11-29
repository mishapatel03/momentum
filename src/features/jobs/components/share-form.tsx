"use client";

import { Inbox } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";
import { toast } from "sonner";

import { FieldError } from "@/components/field-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { SharedJob } from "@/domain/share";

import { addToInbox } from "../actions";
import type { AddToInboxState } from "../schema";

const initialState: AddToInboxState = { status: "idle" };

/** Confirm screen for a job shared from another app; saves it to the inbox. */
export function ShareForm({ shared }: { shared: SharedJob }) {
  const router = useRouter();
  const [state, formAction, isPending] = useActionState(addToInbox, initialState);

  useEffect(() => {
    if (state.status === "success") {
      toast.success("Saved to your inbox 📥");
      router.replace("/jobs");
    }
    if (state.status === "error" && state.message) toast.error(state.message);
  }, [state, router]);

  const errors = state.fieldErrors;
  const values = state.values;

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <div className="flex flex-col gap-2">
        <Label htmlFor="share-url">Job link</Label>
        <Input
          id="share-url"
          name="url"
          type="url"
          inputMode="url"
          defaultValue={values?.url ?? shared.url ?? ""}
          aria-invalid={Boolean(errors?.url)}
          aria-describedby="share-url-error"
        />
        <FieldError id="share-url-error" message={errors?.url} />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="share-title">Title (optional)</Label>
        <Input
          id="share-title"
          name="title"
          defaultValue={values?.title ?? shared.title ?? ""}
          aria-invalid={Boolean(errors?.title)}
          aria-describedby="share-title-error"
        />
        <FieldError id="share-title-error" message={errors?.title} />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="share-company">Company (optional)</Label>
        <Input
          id="share-company"
          name="company"
          defaultValue={values?.company ?? shared.company ?? ""}
          aria-invalid={Boolean(errors?.company)}
          aria-describedby="share-company-error"
        />
        <FieldError id="share-company-error" message={errors?.company} />
      </div>
      <Button type="submit" size="lg" disabled={isPending}>
        <Inbox aria-hidden />
        {isPending ? "Saving…" : "Save to inbox"}
      </Button>
    </form>
  );
}
