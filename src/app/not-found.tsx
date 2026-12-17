import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center justify-center px-6 py-24 text-center">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#3B6E5C]">
        Page not found
      </p>
      <h1 className="mt-2 font-serif text-3xl font-medium text-[#1C2421]">
        Let&apos;s head back to quiet ground.
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-[#5C6660]">
        The page you were looking for doesn&apos;t exist or may have moved.
      </p>
      <Link
        href="/"
        className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#3B6E5C] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#2F5A4B]"
      >
        <ArrowLeft className="h-4 w-4" />
        Return to Today
      </Link>
    </div>
  );
}
