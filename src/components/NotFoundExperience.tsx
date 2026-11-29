"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BeaconCanvas } from "./BeaconCanvas";
import { lookupWaybackSnapshot, suggestRoutes, WaybackMatch } from "@/lib/wayfinder";
import { LostNote, supabase } from "@/lib/supabase";

export function NotFoundExperience() {
  const [currentPath, setCurrentPath] = useState("/unknown-route");
  const [fullUrl, setFullUrl] = useState("");
  const [notes, setNotes] = useState<LostNote[]>([]);
  const [noteInput, setNoteInput] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [wayback, setWayback] = useState<WaybackMatch | null>(null);
  const [muted, setMuted] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");

  const audioCtxRef = useRef<AudioContext | null>(null);

  const playSignalTone = () => {
    if (muted) return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === "suspended") {
        ctx.resume();
      }
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(404, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(194, ctx.currentTime + 0.18);

      gain.gain.setValueAtTime(0.06, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.19);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.2);
    } catch {
      // Ignore browser audio errors
    }
  };

  useEffect(() => {
    const path = window.location.pathname || "/unknown-route";
    const href = window.location.href;
    setCurrentPath(path);
    setFullUrl(href);

    lookupWaybackSnapshot(href).then(setWayback);

    if (supabase) {
      supabase
        .from("lost_notes")
        .select("*")
        .eq("missing_path", path)
        .order("created_at", { ascending: false })
        .limit(10)
        .then(({ data }) => {
          if (data) setNotes(data);
        });
    }
  }, []);

  const handleNoteSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = noteInput.trim();
    if (!trimmed || submitting) return;

    if (!supabase) {
      setStatusMsg("Guestbook database is not configured yet.");
      return;
    }

    setSubmitting(true);
    setStatusMsg(null);

    const { data, error } = await supabase
      .from("lost_notes")
      .insert([{ missing_path: currentPath, message: trimmed }])
      .select()
      .single();

    setSubmitting(false);

    if (error || !data) {
      setStatusMsg("Could not pin note right now. Please try again.");
      return;
    }

    setNotes((prev) => [data, ...prev]);
    setNoteInput("");
    setStatusMsg("Field note pinned to this broken coordinate.");
    playSignalTone();
  };

  const suggestions = suggestRoutes(`${currentPath} ${searchQuery}`);

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5">
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-orange-400">
              HTTP 404 · Page Not Found
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
              This route does not exist.
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Requested path:{" "}
              <code className="rounded bg-slate-900 px-1.5 py-0.5 text-sky-300">{currentPath}</code>
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                const nextMuted = !muted;
                setMuted(nextMuted);
                if (!nextMuted) setTimeout(playSignalTone, 30);
              }}
              aria-pressed={!muted}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-sky-400"
            >
              {muted ? "Sound: Muted" : "Sound: On"}
            </button>

            <Link
              href="/"
              className="rounded-lg bg-orange-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-orange-400"
            >
              Return Home
            </Link>
          </div>
        </header>

        <div className="mt-8 grid gap-8 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-5">
            <BeaconCanvas onPulse={playSignalTone} />

            <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
              <h2 className="text-sm font-semibold text-slate-200">Archive Check (Wayback CDX)</h2>
              {wayback ? (
                <div className="mt-2 space-y-2 text-xs text-slate-300">
                  <p>
                    Snapshot found for <span className="font-mono text-sky-300">{wayback.originalUrl}</span> (
                    <span className="font-mono">{wayback.timestamp}</span>).
                  </p>
                  <a
                    href={wayback.archiveUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block rounded-md border border-sky-500/40 bg-sky-500/10 px-3 py-1.5 font-medium text-sky-300"
                  >
                    Open Archived Snapshot ↗
                  </a>
                </div>
              ) : (
                <p className="mt-2 text-xs text-slate-400">
                  No archived snapshot found yet for{" "}
                  <span className="font-mono">{fullUrl || currentPath}</span>.
                </p>
              )}
            </section>
          </div>

          <div className="space-y-6 lg:col-span-7">
            <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
              <h2 className="text-base font-semibold text-white">Find where you meant to go</h2>
              <label htmlFor="route-search" className="sr-only">
                Filter available routes
              </label>
              <input
                id="route-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Type a keyword (e.g., home, signal)..."
                className="mt-3 w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
              />

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {suggestions.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="rounded-xl border border-slate-800 bg-slate-950 p-3 transition hover:border-orange-400/70"
                  >
                    <div className="text-sm font-semibold text-white">{item.label}</div>
                    <div className="mt-0.5 font-mono text-xs text-orange-300">{item.href}</div>
                    <p className="mt-1 text-xs text-slate-400">{item.reason}</p>
                  </Link>
                ))}
              </div>
            </section>

            <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
              <h2 className="text-base font-semibold text-white">Guestbook of the Lost</h2>
              <p className="mt-1 text-xs text-slate-400">
                Leave a note for the next person who hits{" "}
                <code className="text-sky-300">{currentPath}</code>.
              </p>

              <form onSubmit={handleNoteSubmit} className="mt-3 flex flex-col gap-2.5 sm:flex-row">
                <label htmlFor="lost-note" className="sr-only">
                  Note for this missing route
                </label>
                <input
                  id="lost-note"
                  type="text"
                  maxLength={240}
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="Write a breadcrumb for the next lost traveler..."
                  className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-sky-400 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-sky-300 disabled:opacity-50"
                >
                  {submitting ? "Saving..." : "Pin Note"}
                </button>
              </form>

              {statusMsg && (
                <p role="status" className="mt-2 text-xs text-emerald-400">
                  {statusMsg}
                </p>
              )}

              <ul className="mt-4 space-y-2.5">
                {notes.length === 0 ? (
                  <li className="rounded-lg border border-dashed border-slate-800 p-3 text-xs text-slate-500">
                    No notes pinned on this route yet.
                  </li>
                ) : (
                  notes.map((note) => (
                    <li
                      key={note.id}
                      className="rounded-lg border border-slate-800/90 bg-slate-950/90 p-3 text-sm text-slate-200"
                    >
                      <p>{note.message}</p>
                      <span className="mt-1 block font-mono text-[11px] text-slate-500">
                        {new Date(note.created_at).toLocaleString()}
                      </span>
                    </li>
                  ))
                )}
              </ul>
            </section>
          </div>
        </div>
      </div>
    </main>
  );
}
