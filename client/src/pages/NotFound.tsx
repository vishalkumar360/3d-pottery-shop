import { useEffect } from "react";
import { Link } from "wouter";
import { PageShell, primaryBtn } from "@/components/shop/ui";

// Hosting answers this path with HTTP 404 while still serving the app.
const NOT_FOUND_PATH = "/404";

// Render for unknown routes and for items the server confirmed missing.
// The redirect is irreversible: never render while loading, on other errors, or before auth resolves.
export default function NotFound() {
  useEffect(() => {
    const robots = document.createElement("meta");
    robots.name = "robots";
    robots.content = "noindex";
    document.head.appendChild(robots);
    // Full-page navigation: a client-side route change sends no request, so no 404 status.
    if (window.location.pathname.replace(/\/$/, "") !== NOT_FOUND_PATH) {
      window.location.replace(NOT_FOUND_PATH);
    }
    return () => robots.remove();
  }, []);

  return (
    <PageShell>
      <div className="flex min-h-[65dvh] flex-col items-start justify-center gap-8">
        <h1 className="display text-[56px] leading-[0.95] md:text-[96px]">Nothing on this shelf.</h1>
        <Link href="/" className={`${primaryBtn} w-auto px-10`}>
          Back to the studio
        </Link>
      </div>
    </PageShell>
  );
}
