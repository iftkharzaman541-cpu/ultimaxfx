import { NextRequest, NextResponse } from "next/server";
import { claimSundayBuilderSalary, evaluateAndSyncUserBuilderRank } from "@/lib/_builder";

function resolveUserId(req: NextRequest): number {
  const qId = Number(req.nextUrl.searchParams.get("userId") || 0);
  if (qId > 0) return qId;
  const hId = Number(req.headers.get("x-user-id") || 0);
  if (hId > 0) return hId;
  return 0;
}

export async function GET(req: NextRequest) {
  try {
    const userId = resolveUserId(req);
    if (!userId) return NextResponse.json({ ok: false, error: "Missing userId" }, { status: 400 });
    const status = await evaluateAndSyncUserBuilderRank(userId);
    return NextResponse.json({ ok: true, data: status });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err?.message || "Failed to load builder status" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const userId = Number(body?.userId || resolveUserId(req) || 0);
    const action = String(body?.action || "claim_sunday_salary");
    if (!userId) return NextResponse.json({ ok: false, error: "Missing userId" }, { status: 400 });
    if (action === "sync") {
      const status = await evaluateAndSyncUserBuilderRank(userId);
      return NextResponse.json({ ok: true, data: status });
    }
    const result = await claimSundayBuilderSalary(userId);
    const refreshed = await evaluateAndSyncUserBuilderRank(userId);
    return NextResponse.json({ ...result, data: refreshed }, { status: result.ok ? 200 : 400 });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err?.message || "Builder action failed" }, { status: 500 });
  }
}
