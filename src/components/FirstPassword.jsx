"use client";

// Popup after login for people who still use the password the portal made for them.
// "Yes" opens the Change password form; "Not now" closes the popup until the next login.

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ASK_KEY, useAuth } from "@/lib/auth";
import Modal from "@/components/ui/Modal";
import Button from "@/components/ui/Button";

export default function FirstPassword() {
  const { user } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  // Opens only after a login, not each time a page opens
  useEffect(() => {
    if (user.mustChangePassword && sessionStorage.getItem(ASK_KEY)) setOpen(true);
  }, [user.mustChangePassword]);

  // Closes the popup and removes the note
  function close() {
    sessionStorage.removeItem(ASK_KEY);
    setOpen(false);
  }

  return (
    <Modal
      open={open}
      onClose={close}
      width={440}
      title="Do you want to change your password?"
      footer={
        <>
          <Button variant="outline" onClick={close}>
            Not now
          </Button>
          <Button
            data-autofocus
            onClick={() => {
              close();
              router.push("/account?change=password");
            }}
          >
            Yes, change password
          </Button>
        </>
      }
    >
      <p className="text-ink-2">You signed in with a password that the portal made for you. The person who created your account has seen it, so it&apos;s safer to choose your own.</p>
    </Modal>
  );
}
