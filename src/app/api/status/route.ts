import { NextRequest, NextResponse } from "next/server";
import { readQuota } from "@/lib/limits";
import { getVisitor, setVisitorCookie } from "@/lib/visitor";


/** How many messages this browser has left. Reading it costs nothing. */
export async function GET(req: NextRequest) {
  const visitor = getVisitor(req);
  const quota = await readQuota(visitor.id);
  const res = NextResponse.json({ quota }, { headers: { "cache-control": "no-store" } });
  if (visitor.isNew) setVisitorCookie(res, visitor.id);
  return res;
}
