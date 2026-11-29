import SignalWorldLab from "../../components/SignalWorldLab";

export const metadata = {
  title: "WAYFINDER — 3D Lost Signal Lab",
  description:
    "Interactive WebGL 3D network globe, real-time HTTP 404 probe, Route DNA graph, and Wayback archive recovery.",
};

export default function LostSignalDemoPage() {
  return (
    <SignalWorldLab
      initialTarget="/archive/missing-resource"
      forced404={false}
    />
  );
}
