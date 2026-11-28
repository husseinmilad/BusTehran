import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { favoriteRoutes } from "@/db/schema";
import { getStation } from "@/lib/transit";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const cookieName = "tehranro_guest";
function ownerOf(request: NextRequest) {
  const cookie = request.cookies.get(cookieName)?.value;
  return cookie && /^[a-f0-9-]{36}$/i.test(cookie) ? cookie : randomUUID();
}
function withCookie(response: NextResponse, owner: string) {
  response.cookies.set(cookieName, owner, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 365 });
  return response;
}
export async function GET(request: NextRequest) {
  const owner = ownerOf(request);
  try {
    const rows = await db.select().from(favoriteRoutes).where(eq(favoriteRoutes.owner, owner)).orderBy(desc(favoriteRoutes.createdAt)).limit(100);
    return withCookie(NextResponse.json({ favorites: rows.map(row => ({ id: row.id, originId: row.originId, destinationId: row.destinationId, createdAt: row.createdAt, originName: getStation(row.originId)?.name || "ایستگاه مبدأ", destinationName: getStation(row.destinationId)?.name || "ایستگاه مقصد" })) }), owner);
  } catch { return withCookie(NextResponse.json({ error: "دریافت مسیرهای ذخیره‌شده ممکن نیست." }, { status: 500 }), owner); }
}
export async function POST(request: NextRequest) {
  const owner = ownerOf(request);
  try {
    const body = await request.json();
    if (typeof body.originId !== "string" || typeof body.destinationId !== "string" || body.originId === body.destinationId || !getStation(body.originId) || !getStation(body.destinationId)) return withCookie(NextResponse.json({ error: "ایستگاه معتبر انتخاب کنید." }, { status: 400 }), owner);
    await db.insert(favoriteRoutes).values({ owner, originId: body.originId, destinationId: body.destinationId }).onConflictDoNothing();
    return withCookie(NextResponse.json({ ok: true }), owner);
  } catch { return withCookie(NextResponse.json({ error: "ذخیرهٔ مسیر ممکن نیست." }, { status: 500 }), owner); }
}
export async function DELETE(request: NextRequest) {
  const owner = ownerOf(request), id = Number(request.nextUrl.searchParams.get("id"));
  if (!Number.isInteger(id) || id < 1) return withCookie(NextResponse.json({ error: "شناسه نامعتبر است." }, { status: 400 }), owner);
  try { await db.delete(favoriteRoutes).where(and(eq(favoriteRoutes.owner, owner), eq(favoriteRoutes.id, id))); return withCookie(NextResponse.json({ ok: true }), owner); }
  catch { return withCookie(NextResponse.json({ error: "حذف مسیر ممکن نیست." }, { status: 500 }), owner); }
}
