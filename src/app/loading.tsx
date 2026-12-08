export default function Loading() {
  return (
    <main aria-label="Loading VibeFlow" aria-busy="true" className="mx-auto w-full max-w-7xl px-4 sm:px-6 py-8 sm:py-10 space-y-8">
      <div className="space-y-3">
        <div className="h-3 w-28 rounded-full bg-white/10 animate-pulse" />
        <div className="h-10 w-64 max-w-full rounded-xl bg-white/10 animate-pulse" />
        <div className="h-4 w-96 max-w-full rounded-lg bg-white/[0.06] animate-pulse" />
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="rounded-2xl border border-white/10 bg-white/[0.03] p-3 space-y-3">
            <div className="aspect-square rounded-xl bg-white/[0.07] animate-pulse" />
            <div className="h-4 w-3/4 rounded bg-white/10 animate-pulse" />
            <div className="h-3 w-1/2 rounded bg-white/[0.06] animate-pulse" />
          </div>
        ))}
      </div>
    </main>
  );
}
