/** Shown the moment a tab is tapped, while the page's data loads. */
export default function Loading() {
  return (
    <div role="status" className="flex animate-pulse flex-col gap-6 motion-reduce:animate-none">
      <span className="sr-only">Loading</span>
      <div className="h-8 w-40 rounded-md bg-accent-soft" />
      <div className="h-28 rounded-lg bg-accent-soft" />
      <div className="h-40 rounded-lg bg-accent-soft" />
    </div>
  );
}
