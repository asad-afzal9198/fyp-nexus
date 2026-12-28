// Page shown when an address doesn't exist

import Link from "next/link";

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center bg-paper px-6 text-center">
      <div>
        <p className="num text-[72px] font-semibold leading-none text-forest">404</p>
        <h1 className="mt-3 text-2xl font-semibold">This page isn't on the route</h1>
        <p className="mt-2 text-ink-2">The link may be old, or the page was moved.</p>
        <Link href="/" className="mt-6 inline-flex h-10 items-center rounded-tile bg-forest px-4 text-sm font-medium text-white hover:bg-forest-mid">
          Go to my dashboard
        </Link>
      </div>
    </main>
  );
}
