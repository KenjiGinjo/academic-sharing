import { cookies } from "next/headers";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const VIEW_COOKIE = "as_pv";
export const VIEW_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_COOKIE_ENTRIES = 40;

export function parseViewCookie(raw: string | undefined): Map<string, number> {
  const seen = new Map<string, number>();
  if (!raw) return seen;

  for (const part of raw.split(",")) {
    const sep = part.lastIndexOf(":");
    if (sep <= 0) continue;
    const id = part.slice(0, sep);
    const ts = Number.parseInt(part.slice(sep + 1), 36);
    if (!id || !Number.isFinite(ts)) continue;
    seen.set(id, ts);
  }
  return seen;
}

export function serializeViewCookie(seen: Map<string, number>, now: number) {
  return [...seen.entries()]
    .filter(([, ts]) => now - ts < VIEW_TTL_MS)
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_COOKIE_ENTRIES)
    .map(([id, ts]) => `${id}:${ts.toString(36)}`)
    .join(",");
}

export function hasRecentView(
  seen: Map<string, number>,
  postId: string,
  now: number,
) {
  const ts = seen.get(postId);
  return ts != null && now - ts < VIEW_TTL_MS;
}

export async function recordPostView(postId: string): Promise<{
  counted: boolean;
  cookieValue?: string;
}> {
  const post = await prisma.post.findFirst({
    where: { id: postId, published: true },
    select: { id: true, authorId: true },
  });
  if (!post) return { counted: false };

  const session = await auth();
  if (
    session?.user?.personId &&
    post.authorId &&
    session.user.personId === post.authorId
  ) {
    return { counted: false };
  }

  const now = Date.now();
  const cookieStore = await cookies();
  const seen = parseViewCookie(cookieStore.get(VIEW_COOKIE)?.value);
  if (hasRecentView(seen, post.id, now)) {
    return { counted: false };
  }

  await prisma.post.update({
    where: { id: post.id },
    data: { viewCount: { increment: 1 } },
  });

  seen.set(post.id, now);
  return { counted: true, cookieValue: serializeViewCookie(seen, now) };
}
