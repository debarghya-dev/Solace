export default function CompanionLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading Companion"
      className="mx-auto max-w-[1240px] px-2.5 pt-2.5 sm:px-6 sm:pt-3 md:pt-4 lg:px-8"
    >
      <div className="flex h-[calc(100dvh-8.75rem-env(safe-area-inset-bottom))] min-h-[380px] gap-4 sm:h-[calc(100dvh-9.35rem-env(safe-area-inset-bottom))] md:h-[calc(100dvh-6rem)] md:min-h-[480px]">
        <aside className="solace-card hidden w-[260px] shrink-0 flex-col overflow-hidden rounded-3xl p-3.5 lg:flex xl:w-[276px]">
          <div className="h-10 animate-pulse rounded-full bg-[#E6EFEA]" />
          <div className="mt-4 space-y-2.5">
            <div className="h-14 animate-pulse rounded-2xl bg-[#F2EFE9]" />
            <div className="h-14 animate-pulse rounded-2xl bg-[#F7F5F0]" />
            <div className="h-14 animate-pulse rounded-2xl bg-[#F7F5F0]" />
          </div>
        </aside>
        <section className="solace-card flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl sm:rounded-3xl">
          <div className="flex items-center justify-between gap-3 border-b border-[#E8E4DC] bg-[#FAF9F6] px-4 py-3.5 sm:px-6">
            <div className="space-y-1.5">
              <div className="h-5 w-48 animate-pulse rounded-lg bg-[#E8E4DC]" />
              <div className="h-3 w-64 max-w-full animate-pulse rounded bg-[#EFECE6]" />
            </div>
            <div className="hidden h-9 w-56 animate-pulse rounded-full bg-[#EFECE6] sm:block" />
          </div>
          <div className="flex-1 space-y-4 px-4 py-6 sm:px-8">
            <div className="mx-auto max-w-2xl space-y-4">
              <div className="ml-auto h-16 w-2/3 animate-pulse rounded-2xl bg-[#E6EFEA]" />
              <div className="h-32 w-5/6 animate-pulse rounded-2xl bg-[#F2EFE9]" />
              <div className="ml-auto h-12 w-1/2 animate-pulse rounded-2xl bg-[#E6EFEA]/70" />
            </div>
          </div>
          <div className="border-t border-[#E8E4DC] bg-white px-4 py-3.5 sm:px-6">
            <div className="mx-auto h-12 max-w-2xl animate-pulse rounded-2xl bg-[#F7F5F0]" />
          </div>
        </section>
      </div>
    </div>
  );
}
