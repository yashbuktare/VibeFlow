export default function DiscoverLoading() {
  return (
    <main aria-label="Loading Discover" aria-busy="true" className="mx-auto w-full max-w-7xl px-4 sm:px-6 py-8 space-y-7">
      <div className="space-y-3">
        <div className="h-10 w-56 rounded-xl bg-white/10 animate-pulse" />
        <div className="h-4 w-80 max-w-full rounded-lg bg-white/[0.06] animate-pulse" />
      </div>
      <div className="flex flex-wrap gap-2">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="h-9 w-24 rounded-full bg-white/[0.07] animate-pulse" />
        ))}
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
        {Array.from({ length: 12 }, (_, i) => (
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
