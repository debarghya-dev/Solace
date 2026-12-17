export default function InsightsLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading Insights"
      className="mx-auto max-w-[1240px] space-y-4 px-3.5 pt-4 sm:space-y-6 sm:px-6 sm:pt-6 lg:px-8"
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-2">
          <div className="h-3 w-32 animate-pulse rounded bg-[#DCEBE3]" />
          <div className="h-8 w-64 animate-pulse rounded-xl bg-[#E8E4DC]" />
          <div className="h-4 w-96 max-w-full animate-pulse rounded bg-[#EFECE6]" />
        </div>
        <div className="h-10 w-64 max-w-full animate-pulse rounded-full bg-white" />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-28 animate-pulse rounded-2xl border border-[#E8E4DC] bg-white sm:rounded-3xl"
          />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-12">
        <div className="h-[310px] animate-pulse rounded-2xl border border-[#E8E4DC] bg-white sm:rounded-3xl lg:col-span-8" />
        <div className="h-[310px] animate-pulse rounded-2xl border border-[#E8E4DC] bg-white sm:rounded-3xl lg:col-span-4" />
      </div>
    </div>
  );
}
