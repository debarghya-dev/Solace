export default function Loading() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading page"
      className="mx-auto max-w-[1240px] space-y-4 px-3.5 pt-4 sm:space-y-6 sm:px-6 sm:pt-6 lg:px-8"
    >
      <div className="h-40 animate-pulse rounded-2xl border border-[#E8E4DC] bg-[#EFECE6]/80 sm:h-48 sm:rounded-3xl" />
      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-12">
        <div className="h-80 animate-pulse rounded-2xl border border-[#E8E4DC] bg-white/80 sm:rounded-3xl lg:col-span-7" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:col-span-5 lg:grid-cols-1 lg:gap-6">
          <div className="h-44 animate-pulse rounded-2xl border border-[#E8E4DC] bg-white/80 sm:rounded-3xl" />
          <div className="h-40 animate-pulse rounded-2xl border border-[#E8E4DC] bg-white/80 sm:rounded-3xl" />
        </div>
      </div>
    </div>
  );
}
