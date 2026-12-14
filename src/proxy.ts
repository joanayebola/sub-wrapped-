import { NextResponse, type NextRequest } from "next/server";

/**
 * Cheap checks that run before streaming starts, so obviously unreachable
 * private pages get a real 404 status (pages stream, and a 404 decided during
 * rendering can only render the not-found UI with a 200). Ownership itself is
 * still checked in the page against the database.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SLUG = /^[a-z0-9-]{6,80}$/;

export function proxy(req: NextRequest) {
  const parts = req.nextUrl.pathname.split("/").filter(Boolean);
  const [section, id] = parts;
  let missing = false;
  if (section === "wrapped" || section === "generate") {
    // Private pages need the owner cookie; without one nothing here can be yours.
    missing = !UUID.test(id ?? "") || !req.cookies.has("sw_owner");
  } else if (section === "w") {
    missing = !SLUG.test(id ?? "");
  }
  if (missing) return NextResponse.rewrite(new URL("/__not-found", req.url), { status: 404 });
  return NextResponse.next();
}

export const config = {
  matcher: ["/wrapped/:path+", "/generate/:path+", "/w/:path+"],
};
