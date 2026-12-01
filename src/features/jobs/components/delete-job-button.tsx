"use client";

import { Trash2 } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

import { deleteJob } from "../actions";

type DeleteJobButtonProps = {
  jobId: string;
  label: string;
  /** Called once deleted, e.g. to hide the row right away. */
  onDeleted?: (jobId: string) => void;
};

/** "Not interested": deletes the job for good; Gmail alerts won't bring it back. */
export function DeleteJobButton({ jobId, label, onDeleted }: DeleteJobButtonProps) {
  const [isPending, startTransition] = useTransition();

  function handleClick() {
    startTransition(async () => {
      const result = await deleteJob(jobId);
      if (result.ok) {
        onDeleted?.(jobId);
        toast.success("Deleted. It won't be imported again.");
      } else {
        toast.error(result.message);
      }
    });
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      onClick={handleClick}
      disabled={isPending}
      title="Not interested (delete)"
      aria-label={`Not interested: delete ${label}`}
    >
      <Trash2 aria-hidden />
    </Button>
  );
}
