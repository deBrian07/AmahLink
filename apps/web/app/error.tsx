"use client";

export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto max-w-xl px-4 py-20">
      <h1 className="text-3xl font-semibold">Something went wrong</h1>
      <p className="mt-3 text-[#66736b]">{error.message}</p>
      <button className="mt-4 rounded-md bg-[#256a5b] px-4 py-3 font-semibold text-white" onClick={reset}>
        Try again
      </button>
    </main>
  );
}
