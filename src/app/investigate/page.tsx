"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import ForensicsLab from "@/components/ForensicsLab";

function InvestigateContent() {
  const searchParams = useSearchParams();
  const target =
    searchParams.get("target") || "https://example.com/products/old-model";

  return <ForensicsLab initialTarget={target} forced404={false} />;
}

export default function InvestigatePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center font-mono text-xs text-zinc-400">
          Initializing Signal Forensics Lab...
        </div>
      }
    >
      <InvestigateContent />
    </Suspense>
  );
}
