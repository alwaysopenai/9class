/**
 * Instant loading shells. Shown the moment a navigation starts (and
 * prefetched with the link), so a tap never sits on a frozen screen
 * while the page data travels from the database.
 */
export function PageSkeleton() {
  return (
    <div className="space-y-6" aria-hidden="true">
      <div className="space-y-2">
        <div className="skeleton h-3 w-24" />
        <div className="skeleton h-8 w-56 max-w-full" />
        <div className="skeleton h-4 w-80 max-w-full" />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div key={item} className="card space-y-3 p-5">
            <div className="skeleton h-5 w-5" />
            <div className="skeleton h-7 w-14" />
            <div className="skeleton h-3 w-20" />
          </div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="card space-y-3 p-6">
          <div className="skeleton h-3 w-28" />
          <div className="skeleton h-6 w-64 max-w-full" />
          <div className="skeleton h-4 w-full" />
          <div className="skeleton h-4 w-2/3" />
          <div className="skeleton h-10 w-36" />
        </div>
        <div className="card space-y-3 p-6">
          <div className="skeleton h-6 w-40" />
          <div className="skeleton h-4 w-full" />
          <div className="skeleton h-4 w-3/4" />
          <div className="skeleton h-10 w-full" />
        </div>
      </div>
      <div className="space-y-3">
        {[0, 1, 2].map((item) => (
          <div key={item} className="card flex items-center gap-3 p-5">
            <div className="skeleton h-11 w-11 shrink-0" />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="skeleton h-4 w-48 max-w-full" />
              <div className="skeleton h-3 w-72 max-w-full" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ChatSkeleton() {
  return (
    <div className="flex h-full min-h-0 flex-col" aria-hidden="true">
      <div className="flex shrink-0 gap-1 border-b border-stone-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
        {[0, 1, 2].map((item) => (
          <div key={item} className="skeleton h-8 flex-1 sm:w-28 sm:flex-none" />
        ))}
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-hidden bg-stone-50/60 px-4 py-4 dark:bg-slate-950/30">
        <div className="skeleton h-10 w-56 max-w-[75%]" />
        <div className="skeleton ms-auto h-10 w-64 max-w-[75%]" />
        <div className="skeleton h-14 w-72 max-w-[80%]" />
        <div className="skeleton ms-auto h-10 w-48 max-w-[70%]" />
        <div className="skeleton h-10 w-60 max-w-[75%]" />
      </div>
      <div className="flex shrink-0 items-center gap-2 border-t border-stone-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900">
        <div className="skeleton h-11 w-11 shrink-0 rounded-full" />
        <div className="skeleton h-11 flex-1 rounded-3xl" />
        <div className="skeleton h-11 w-11 shrink-0 rounded-full" />
      </div>
    </div>
  );
}
