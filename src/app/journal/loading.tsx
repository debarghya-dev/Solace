export default function JournalLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading Journal"
      className="mx-auto max-w-[1240px] space-y-4 px-3.5 pt-4 sm:space-y-6 sm:px-6 sm:pt-6 lg:px-8"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <div className="h-3 w-36 animate-pulse rounded bg-[#DCEBE3]" />
          <div className="h-8 w-72 max-w-full animate-pulse rounded-xl bg-[#E8E4DC]" />
          <div className="h-4 w-96 max-w-full animate-pulse rounded bg-[#EFECE6]" />
        </div>
        <div className="h-10 w-full animate-pulse rounded-full bg-[#DCEBE3] sm:w-32" />
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:gap-6">
        <div className="solace-card hidden space-y-3 rounded-3xl p-4 lg:col-span-4 lg:block">
          <div className="h-10 animate-pulse rounded-full bg-[#F2EFE9]" />
          <div className="h-24 animate-pulse rounded-2xl bg-[#F2EFE9]" />
          <div className="h-24 animate-pulse rounded-2xl bg-[#F7F5F0]" />
          <div className="h-24 animate-pulse rounded-2xl bg-[#F7F5F0]" />
        </div>
        <div className="solace-card space-y-4 rounded-2xl p-4 sm:rounded-3xl sm:p-6 lg:col-span-8 lg:p-8">
          <div className="h-8 w-2/3 animate-pulse rounded-full bg-[#F2EFE9]" />
          <div className="h-8 w-3/4 animate-pulse rounded-xl bg-[#E8E4DC]" />
          <div className="h-48 animate-pulse rounded-2xl bg-[#F7F5F0]" />
          <div className="flex gap-2.5">
            <div className="h-10 w-32 animate-pulse rounded-full bg-[#E8E4DC]" />
            <div className="h-10 w-44 animate-pulse rounded-full bg-[#DCEBE3]" />
          </div>
        </div>
      </div>
    </div>
  );
}
