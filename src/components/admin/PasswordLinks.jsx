"use client";

// Popup with the password links that were just made

import { useState } from "react";
import { toast } from "sonner";
import { Copy, Download } from "lucide-react";
import { errorMessage } from "@/lib/api";
import { postDownload } from "@/lib/download";
import Modal from "@/components/ui/Modal";
import Button from "@/components/ui/Button";
import { PasswordNote } from "@/components/admin/ExportUsers";

// Saves an Excel sheet with one personal link per row
export async function downloadLinks(accounts, title) {
  try {
    await postDownload("/admin/users/links-sheet", { accounts, title }, "password-links.xlsx");
  } catch (err) {
    toast.error(errorMessage(err));
  }
}

// Shows links that were just made: one to copy, or many as a sheet.
// issued: { accounts: [{ name, email, role, rollNumber, link }], emailed, skipped }
export default function PasswordLinks({ issued, onClose }) {
  const [busy, setBusy] = useState(false);
  const accounts = issued?.accounts || [];
  const one = accounts.length === 1 ? accounts[0] : null;

  // Downloads all links as an Excel file
  const download = async () => {
    setBusy(true);
    await downloadLinks(accounts);
    setBusy(false);
  };
  // Copies one link
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(one.link);
      toast.success("Link copied");
    } catch {
      toast.error("Couldn't copy. Select the link and copy it yourself.");
    }
  };

  let description;
  if (one) description = issued.emailed ? `Emailed to ${one.email}. You can also copy it and send it another way.` : `Send this to ${one.name}, for example on WhatsApp. They open it and choose their own password.`;
  else description = issued?.emailed ? "The links are being emailed now. Download the sheet if you also want to send them another way." : "Download the sheet and send each person their own link.";

  return (
    <Modal
      open={!!issued}
      onClose={onClose}
      title={one ? `Password link for ${one.name}` : `${accounts.length} password links ready`}
      description={description}
      footer={
        <>
          {!one && (
            <Button variant="outline" onClick={download} loading={busy}>
              <Download className="h-4 w-4" aria-hidden="true" /> Download links (Excel)
            </Button>
          )}
          <Button onClick={onClose}>Done</Button>
        </>
      }
    >
      <div className="space-y-3">
        {one && (
          <div className="flex items-center gap-2 rounded-tile border border-line-strong bg-paper py-2 pl-4 pr-2">
            <input readOnly value={one.link} aria-label="Password link" onFocus={(e) => e.target.select()} className="min-w-0 flex-1 truncate bg-transparent text-[14px] focus:outline-none" />
            <Button variant="outline" size="sm" onClick={copy}>
              <Copy className="h-4 w-4" aria-hidden="true" /> Copy
            </Button>
          </div>
        )}
        {issued?.skipped > 0 && <p className="text-sm text-risk">{issued.skipped} skipped because the account is deactivated or can&apos;t be managed by you.</p>}
        <PasswordNote>{one ? "The link works once and expires in 7 days." : "Each link works once and expires in 7 days."} Anyone who has it can choose the password, so send it privately. If it gets lost, make a new one and the old one stops working.</PasswordNote>
      </div>
    </Modal>
  );
}
