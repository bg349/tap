/** Re-mounts on every navigation, so each page gently fades and slides in. */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-in flex min-w-0 flex-1 flex-col">{children}</div>;
}
