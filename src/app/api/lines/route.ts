import { getLine, getLines } from "@/lib/transit";
export const runtime = "nodejs";
export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (id) {
    const line = getLine(Number(id));
    return line ? Response.json({ line }) : Response.json({ error: "خط پیدا نشد" }, { status: 404 });
  }
  return Response.json({ lines: getLines() });
}
