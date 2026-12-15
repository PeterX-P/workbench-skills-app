import { NextResponse, type NextRequest } from "next/server";

/**
 * Private preview gate. When PREVIEW_KEY is set, every page needs the preview cookie, which is only given out by
 * /preview/<key>. Without PREVIEW_KEY (local dev, a real launch) this does nothing.
 */
export function proxy(req: NextRequest) {
  const key = process.env.PREVIEW_KEY;
  if (!key) return NextResponse.next();
  const { pathname } = req.nextUrl;
  if (pathname.startsWith("/preview/") || req.cookies.get("preview_key")?.value === key) return NextResponse.next();
  return new NextResponse("This is a private preview. Open it with your preview link.", {
    status: 404, headers: { "content-type": "text/plain; charset=utf-8", "x-robots-tag": "noindex" },
  });
}

export const config = { matcher: "/((?!_next/static|_next/image).*)" };
