import Link from "next/link";
import { ArrowLeft, CheckCircle2, Watch } from "lucide-react";

export const metadata = {
  title: "Smart Watch Series X — Wayfinder Verified Catalog",
  description:
    "Active product destination recovered by WAYFINDER X autonomous route reconstruction.",
};

export default function SmartWatchPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-between px-5 py-10">
      <div className="space-y-6">
        <Link
          href="/lost-signal-demo"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#1E2430] bg-[#0E121A] px-4 py-2 font-mono text-xs text-cyan-300 transition hover:border-cyan-500/40"
        >
          <ArrowLeft className="h-4 w-4" />
          Return to WAYFINDER X Command Lab
        </Link>

        <div className="rounded-2xl border border-emerald-500/30 bg-[#0E121A] p-6 sm:p-8">
          <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/15 px-3 py-1 font-mono text-xs text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" />
            HTTP 200 OK · VERIFIED DESTINATION
          </div>

          <div className="mt-5 flex items-center gap-3">
            <Watch className="h-7 w-7 text-cyan-400" />
            <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              Smart Watch Series X
            </h1>
          </div>

          <p className="mt-3 text-sm leading-relaxed text-zinc-300">
            This canonical product page is indexed in the site manifest at{" "}
            <code className="font-mono text-cyan-300">
              /products/smart-watch
            </code>
            . Broken requests to{" "}
            <code className="font-mono text-rose-300">
              /products/smart-watcch
            </code>{" "}
            resolve here once the Edge redirect rule is activated.
          </p>

          <div className="mt-6 flex flex-wrap gap-3 border-t border-[#1E2430] pt-5 font-mono text-xs">
            <Link
              href="/"
              className="rounded-lg border border-[#1E2430] bg-[#080A0F] px-3.5 py-2 text-zinc-300 hover:text-white"
            >
              Command Home
            </Link>
            <Link
              href="/lost-signal-demo"
              className="rounded-lg border border-[#1E2430] bg-[#080A0F] px-3.5 py-2 text-zinc-300 hover:text-white"
            >
              3D Lost-World Lab
            </Link>
          </div>
        </div>
      </div>

      <footer className="pt-8 font-mono text-xs text-zinc-500">
        WAYFINDER X · CANONICAL DESTINATION ENDPOINT
      </footer>
    </main>
  );
}
