import { getStation, planJourney } from "@/lib/transit";
import type { LineFilter } from "@/lib/transit-types";
export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { originId, destinationId } = body as { originId?: string; destinationId?: string };
    const validFilters: LineFilter[] = ["all", "brt", "city", "feeder", "night", "special"];
    const filter: LineFilter = validFilters.includes(body.filter) ? body.filter : "all";
    if (!originId || !destinationId || !getStation(originId) || !getStation(destinationId) || originId === destinationId) {
      return Response.json({ error: "مبدأ و مقصد معتبر و متفاوت انتخاب کنید." }, { status: 400 });
    }
    const journey = planJourney(originId, destinationId, filter);
    if (!journey) return Response.json({ error: "مسیر مناسبی در داده‌های موجود پیدا نشد. ایستگاه یا نوع خط دیگری را امتحان کنید." }, { status: 404 });
    return Response.json({ journey });
  } catch {
    return Response.json({ error: "امکان محاسبهٔ مسیر وجود ندارد." }, { status: 500 });
  }
}
