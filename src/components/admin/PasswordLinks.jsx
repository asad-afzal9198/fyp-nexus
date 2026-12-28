"use client";

// Popup after creating an account (shows the password) or making password links

import { useState } from "react";
import { toast } from "sonner";
import { Copy, Download } from "lucide-react";
import { errorMessage } from "@/lib/api";
import { postDownload } from "@/lib/download";
import Modal from "@/components/ui/Modal";
import Button from "@/components/ui/Button";
import { PasswordNote } from "@/components/admin/ExportUsers";

// Saves an Excel sheet with one password or link per row
export async function downloadLinks(accounts, title) {
  try {
    await postDownload("/admin/users/links-sheet", { accounts, title }, "password-links.xlsx");
  } catch (err) {
    toast.error(errorMessage(err));
  }
}

// Shows what was just made: one to copy, or many as a sheet.
// issued: { accounts: [{ name, email, role, rollNumber, password or link }], emailed, skipped }
export default function PasswordLinks({ issued, onClose }) {
  const [busy, setBusy] = useState(false);
  const accounts = issued?.accounts || [];
  const one = accounts.length === 1 ? accounts[0] : null;
  const isNew = !!one?.password; // a new account has a password, not a link

  // Downloads all links as an Excel file
  const download = async () => {
    setBusy(true);
    await downloadLinks(accounts);
    setBusy(false);
  };
  // Copies the link, or the email with the password
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(isNew ? `FYP Portal: ${window.location.origin}/login\nEmail: ${one.email}\nPassword: ${one.password}` : one.link);
      toast.success(isNew ? "Email and password copied" : "Link copied");
    } catch {
      toast.error("Couldn't copy. Select the text and copy it yourself.");
    }
  };

  let description;
  if (isNew) description = `Send these to ${one.name}. They can sign in with them right away.`;
  else if (one) description = issued.emailed ? `Emailed to ${one.email}. You can also copy it and send it another way.` : `Send this to ${one.name}, for example on WhatsApp. They open it and choose their own password.`;
  else description = issued?.emailed ? "The links are being emailed now. Download the sheet if you also want to send them another way." : "Download the sheet and send each person their own link.";

  return (
    <Modal
      open={!!issued}
      onClose={onClose}
      title={isNew ? `Account created for ${one.name}` : one ? `Password link for ${one.name}` : `${accounts.length} password links ready`}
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
        {isNew && (
          <div className="rounded-tile border border-line-strong bg-paper p-4">
            <p className="text-[13px] text-ink-3">Email</p>
            <p className="select-all break-all font-medium">{one.email}</p>
            <p className="mt-3 text-[13px] text-ink-3">Password</p>
            <p data-password className="select-all font-mono text-[18px] font-semibold tracking-wide">{one.password}</p>
            <Button variant="outline" size="sm" className="mt-4" onClick={copy}>
              <Copy className="h-4 w-4" aria-hidden="true" /> Copy email and password
            </Button>
          </div>
        )}
        {one && !isNew && (
          <div className="flex items-center gap-2 rounded-tile border border-line-strong bg-paper py-2 pl-4 pr-2">
            <input readOnly value={one.link} aria-label="Password link" onFocus={(e) => e.target.select()} className="min-w-0 flex-1 truncate bg-transparent text-[14px] focus:outline-none" />
            <Button variant="outline" size="sm" onClick={copy}>
              <Copy className="h-4 w-4" aria-hidden="true" /> Copy
            </Button>
          </div>
        )}
        {issued?.skipped > 0 && <p className="text-sm text-risk">{issued.skipped} skipped because the account is deactivated or can&apos;t be managed by you.</p>}
        {isNew ? (
          <PasswordNote>Copy the password now: it isn&apos;t shown again. After signing in, {one.name} is asked whether to change it. If it gets lost, use the key button in the list to make a password link.</PasswordNote>
        ) : (
          <PasswordNote>{one ? "The link works once and expires in 7 days." : "Each link works once and expires in 7 days."} Anyone who has it can choose the password, so send it privately. If it gets lost, make a new one and the old one stops working.</PasswordNote>
        )}
      </div>
    </Modal>
  );
}
