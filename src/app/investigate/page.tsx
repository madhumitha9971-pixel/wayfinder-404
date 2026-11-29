"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import SignalWorldLab from "../../components/SignalWorldLab";

function InvestigateContent() {
  const searchParams = useSearchParams();
  const target =
    searchParams.get("target") || "https://example.com/archive/missing-resource";

  return <SignalWorldLab initialTarget={target} forced404={false} />;
}

export default function InvestigatePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#0B0D10] font-mono text-xs text-zinc-400">
          Initialising 3D Lost-World Lab...
        </div>
      }
    >
      <InvestigateContent />
    </Suspense>
  );
}
