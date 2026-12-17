export default function PracticesLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading Practices"
      className="mx-auto max-w-[1240px] space-y-6 px-3.5 pt-4 sm:space-y-8 sm:px-6 sm:pt-6 lg:px-8"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <div className="h-3 w-28 animate-pulse rounded bg-[#DCEBE3]" />
          <div className="h-8 w-80 max-w-full animate-pulse rounded-xl bg-[#E8E4DC]" />
          <div className="h-4 w-96 max-w-full animate-pulse rounded bg-[#EFECE6]" />
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:flex">
          <div className="h-16 w-full animate-pulse rounded-2xl bg-white sm:w-24" />
          <div className="h-16 w-full animate-pulse rounded-2xl bg-white sm:w-24" />
        </div>
      </div>
      <div className="h-[340px] animate-pulse rounded-2xl border border-[#D4E2DA] bg-[#EEF4F0]/70 sm:rounded-3xl" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
        <div className="h-64 animate-pulse rounded-2xl border border-[#E8E4DC] bg-white sm:rounded-3xl" />
        <div className="h-64 animate-pulse rounded-2xl border border-[#E8E4DC] bg-white sm:rounded-3xl" />
        <div className="h-64 animate-pulse rounded-2xl border border-[#E8E4DC] bg-white sm:rounded-3xl" />
      </div>
    </div>
  );
}
