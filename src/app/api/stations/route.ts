import { getStation, nearbyStations, searchStations } from "@/lib/transit";
export const runtime = "nodejs";
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const id = params.get("id");
  if (id) {
    const station = getStation(id);
    return station ? Response.json({ station }) : Response.json({ error: "ایستگاه پیدا نشد" }, { status: 404 });
  }
  const limit = Number(params.get("limit") || 15);
  const lat = params.get("lat"), lng = params.get("lng");
  const stations = lat !== null && lng !== null ? nearbyStations(Number(lat), Number(lng), limit) : searchStations(params.get("q") || "", limit);
  return Response.json({ stations });
}
