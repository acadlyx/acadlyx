/**
 * Keep route transitions visually quiet without rendering a visual dashboard
 * or a dashboard-shaped loading placeholder.
 */
export default function Loading() {
  return (
    <div role="status" aria-live="polite" className="sr-only">
      Loading page…
    </div>
  );
}
