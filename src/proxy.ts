import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  // Everything except static files, images and /.well-known (Android's
  // assetlinks.json must be served directly, not redirected to sign-in).
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|\\.well-known/|.*\\.(?:svg|png|jpg|jpeg|webp|ico|webmanifest|js)$).*)",
  ],
};
