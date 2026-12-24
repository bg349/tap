import { PageSkeleton } from "@/components/PageSkeleton";

/** Instant skeleton shaped like the page, so nothing jumps when it streams in. */
export default function Loading() {
  return <PageSkeleton width="max-w-2xl" avatar cards={[12, 6, 6]} />;
}
