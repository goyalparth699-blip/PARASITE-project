/**
 * PARASITE — 404 Not Found Page
 * =================================
 * Custom 404 for invalid routes.
 */

import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center min-h-screen text-center px-6">
      <p className="text-6xl font-black text-white/[0.06]">404</p>
      <h1 className="mt-4 text-xl font-semibold text-white/60">Page not found</h1>
      <p className="mt-2 text-sm text-white/30">
        The page you&apos;re looking for doesn&apos;t exist or has moved.
      </p>
      <Link
        href="/"
        className="mt-8 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-500 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-400"
      >
        Go to Dashboard
      </Link>
    </div>
  );
}
