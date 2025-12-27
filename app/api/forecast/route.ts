import { NextResponse } from "next/server";
import { buildForecast } from "@/lib/forecast";

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const horizon = Number(body.horizon ?? 5);
  const smoothingWindow = Number(body.smoothingWindow ?? 5);
  const confidence = Number(body.confidence ?? 0.9);

  const payload = buildForecast({ horizon, smoothingWindow, confidence });

  return NextResponse.json(payload);
}

export async function GET() {
  const payload = buildForecast({ horizon: 5, smoothingWindow: 5, confidence: 0.9 });
  return NextResponse.json(payload);
}
