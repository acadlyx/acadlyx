/**
 * Cover the previous route while the next route is being streamed.
 *
 * A screen-reader-only fallback leaves the outgoing page visible underneath
 * the incoming route. When that page is a dashboard, it can briefly bleed
 * through public-site navigation. Use the public site's neutral canvas as a
 * full-viewport transition surface instead of rendering any workspace shell.
 */
export default function Loading() {
  return (
    <>
      <div
        aria-hidden="true"
        className="fixed inset-0 z-[9999] min-h-screen bg-[#fbfcfa]"
      />
      <div role="status" aria-live="polite" className="sr-only">
        Loading page…
      </div>
    </>
  );
}
