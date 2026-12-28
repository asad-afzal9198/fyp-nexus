"use client";

// Shown when a signed-in user opens an address that doesn't exist

import { Compass } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { ROLE_HOME } from "@/lib/roles";
import Panel from "@/components/ui/Panel";
import Button from "@/components/ui/Button";

// Any signed-in URL that doesn't match a screen
export default function NotFoundInApp() {
  const { user } = useAuth();
  return (
    <Panel className="mx-auto mt-6 max-w-xl">
      <div className="flex flex-col items-center py-8 text-center">
        <span className="mb-4 grid h-14 w-14 place-items-center rounded-full bg-forest-mist text-forest">
          <Compass className="h-6 w-6" aria-hidden="true" />
        </span>
        <h1 className="text-[22px] font-semibold">This page isn't on the route</h1>
        <p className="mt-2 max-w-sm text-ink-2">The link may be old, or the page doesn't exist.</p>
        <Button href={ROLE_HOME[user.role]} variant="outline" className="mt-5">
          Back to dashboard
        </Button>
      </div>
    </Panel>
  );
}
