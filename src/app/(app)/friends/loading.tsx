import { PageSkeleton } from "@/components/PageSkeleton";

/** Instant skeleton shaped like the page, so nothing jumps when it streams in. */
export default function Loading() {
  return <PageSkeleton cards={[6, 6, 6]} />;
}
