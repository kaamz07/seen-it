import { CHIPS } from "@/lib/contract";

// Foundation shell. The interface work replaces this with the capture flow.
export default function Home() {
  return (
    <main className="flex flex-1 flex-col justify-between px-5 pb-8 pt-16">
      <div>
        <p className="text-label text-ink-2">Seen It</p>
        <h1 className="mt-3 text-display text-ink">What did you see?</h1>
        <p className="mt-3 text-body text-ink-2">
          Show it or describe it. See the videos, and whether it&apos;s worth it.
        </p>
      </div>
      <ul className="flex flex-wrap gap-2">
        {CHIPS.map((chip) => (
          <li
            key={chip.id}
            className="rounded-chip bg-surface px-4 py-2.5 text-label text-ink shadow-e1"
          >
            {chip.label}
          </li>
        ))}
      </ul>
    </main>
  );
}
