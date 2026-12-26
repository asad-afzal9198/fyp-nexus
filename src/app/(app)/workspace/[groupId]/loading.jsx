import { Skeleton } from "@/components/ui/Loader";

// Switching tabs keeps the project header and only replaces the content below it
export default function Loading() {
  return (
    <div className="space-y-5">
      <Skeleton className="h-32" />
      <Skeleton className="h-64" />
    </div>
  );
}
