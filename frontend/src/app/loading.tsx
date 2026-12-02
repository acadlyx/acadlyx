/**
 * No visual dashboard or dashboard-shaped fallback belongs in the root
 * route loading state. The outgoing workspace shell is removed by
 * PersistentDashboardRoute when navigation targets the public site.
 */
export default function Loading() {
  return (
    <div role="status" aria-live="polite" className="sr-only">
      Loading page…
    </div>
  );
}
