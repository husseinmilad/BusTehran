import { getLine, getLines, stationCount } from "@/lib/transit";
import TransitApp from "@/components/transit-app";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export default function HomePage() {
  return <TransitApp lines={getLines()} initialLine={getLine(101) || null} stationCount={stationCount()} />;
}
