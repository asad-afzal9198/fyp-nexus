// What the user sees when there is no data or something went wrong

import { AlertCircle, RefreshCw } from "lucide-react";
import Button from "./Button";
import { errorMessage } from "@/lib/api";

// No data: says why and what to do next
export function EmptyState({ icon: Icon, title, text, action }) {
  return (
    <div className="flex flex-col items-center px-4 py-8 text-center sm:px-6 sm:py-12">
      {Icon && (
        <span className="mb-4 grid h-12 w-12 place-items-center rounded-full bg-forest-mist text-forest ring-8 ring-forest-mist/40">
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
      )}
      <h3 className="text-base font-semibold">{title}</h3>
      {text && <p className="mt-1 max-w-sm text-sm text-ink-2 [text-wrap:balance]">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

// Error: shows the message and a button to try again
export function ErrorState({ error, onRetry }) {
  return (
    <div className="panel flex flex-col items-center px-6 py-12 text-center">
      <span className="mb-4 grid h-12 w-12 place-items-center rounded-full bg-risk-tint text-risk ring-8 ring-risk-tint/40">
        <AlertCircle className="h-5 w-5" aria-hidden="true" />
      </span>
      <h3 className="text-base font-semibold">This page couldn't load</h3>
      <p className="mt-1 max-w-md text-sm text-ink-2">{errorMessage(error)}</p>
      {onRetry && (
        <Button variant="outline" size="sm" className="mt-4" onClick={onRetry}>
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Try again
        </Button>
      )}
    </div>
  );
}
