"use client";

import { usePathname } from "next/navigation";
import ForensicsLab from "./ForensicsLab";

export default function NotFoundExperience() {
  const pathname = usePathname() || "/lost-signal-demo";
  return <ForensicsLab initialTarget={pathname} forced404={true} />;
}
