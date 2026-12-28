"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Download, FileText, Trash2 } from "lucide-react";
import { errorMessage } from "@/lib/api";
import { downloadFile } from "@/lib/download";
import Button from "@/components/ui/Button";
import { fileSize } from "@/components/ui/FileDrop";

// The document attached to a proposal, with a download button.
// Pass onRemove to also show a remove button (drafts only).
export default function ProposalFile({ proposal, groupId, onRemove, removing }) {
  const [busy, setBusy] = useState(false);
  if (!proposal.fileName) return null;

  // Downloads the document of the proposal
  async function download() {
    setBusy(true);
    try {
      await downloadFile(`/groups/${groupId}/proposals/${proposal.id}/file`, proposal.fileName);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-tile border border-line px-4 py-3">
      <FileText className="h-5 w-5 shrink-0 text-forest" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[14px] font-medium">{proposal.fileName}</p>
        <p className="text-[12.5px] text-ink-3">{fileSize(proposal.fileSize)}</p>
      </div>
      <Button type="button" variant="outline" size="sm" onClick={download} loading={busy}>
        <Download className="h-4 w-4" aria-hidden="true" /> Download
      </Button>
      {onRemove && (
        <Button type="button" variant="ghost" size="sm" onClick={onRemove} loading={removing}>
          <Trash2 className="h-4 w-4" aria-hidden="true" /> Remove
        </Button>
      )}
    </div>
  );
}
