"use client";

import { usePathname } from "next/navigation";
import SignalWorldLab from "./SignalWorldLab";

export default function NotFoundExperience() {
  const pathname = usePathname() || "/lost-signal-demo";
  return <SignalWorldLab initialTarget={pathname} forced404={true} />;
}
