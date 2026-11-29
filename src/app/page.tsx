import Link from "next/link";

export default function HomePage() {
  return (
    <main className="min-h-screen bg-slate-950 px-4 py-12 text-slate-100 sm:px-6">
      <div className="mx-auto max-w-2xl rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
        <p className="font-mono text-xs uppercase tracking-widest text-orange-400">
          Sector 0x194 · Active Base
        </p>
        <h1 className="mt-2 text-2xl font-bold text-white sm:text-3xl">
          Wayfinder 404 Home Base
        </h1>
        <p className="mt-2 text-sm text-slate-300">
          Every route here is accounted for. Mistype any path to trigger a real HTTP 404 beacon, check archive history, and leave a note for other lost visitors.
        </p>

        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/lost-signal-demo"
            className="rounded-lg bg-orange-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-orange-400"
          >
            Test a Missing Route (404)
          </Link>
        </div>
      </div>
    </main>
  );
}
