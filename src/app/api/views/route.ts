import { NextResponse } from "next/server";
import { recordPostView, VIEW_COOKIE, VIEW_TTL_MS } from "@/lib/views";

export const runtime = "nodejs";

export async function POST(request: Request) {
  let postId = "";
  try {
    const body = (await request.json()) as { postId?: unknown };
    postId = typeof body.postId === "string" ? body.postId.trim() : "";
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!postId) {
    return NextResponse.json({ error: "Missing postId" }, { status: 400 });
  }

  const result = await recordPostView(postId);
  const response = NextResponse.json({ ok: true, counted: result.counted });

  if (result.cookieValue) {
    response.cookies.set(VIEW_COOKIE, result.cookieValue, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: Math.floor(VIEW_TTL_MS / 1000),
    });
  }

  return response;
}
