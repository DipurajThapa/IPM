const ROWS = [
  ["Rent", "₹22,000 reached your account on 3 March"],
  ["Visit", "12 March, 14 photos. Balcony drain cleared"],
  ["Repair", "Kitchen tap replaced, ₹650. You approved it on 9 March"],
  ["Meter", "Reading 04812, photographed"],
  ["Coming up", "Agreement ends on 30 June. Renew or find a new tenant?"],
];

/** Shows owners what they will receive. The figures are invented and labelled so. */
export function SampleReport() {
  return (
    <figure className="rounded-lg bg-white p-6 shadow-[0_18px_50px_rgba(24,38,28,0.14)] sm:p-9">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-2 border-b-2 border-roof pb-4">
        <span className="text-xl font-bold">Your flat in March</span>
        <span className="text-[15px] text-muted">Example with made-up figures</span>
      </figcaption>
      <dl>
        {ROWS.map(([label, value]) => (
          <div key={label} className="grid gap-1 border-b border-line py-4 last:border-0 last:pb-0 sm:grid-cols-[120px_1fr]">
            <dt className="font-semibold">{label}</dt>
            <dd className="text-muted">{value}</dd>
          </div>
        ))}
      </dl>
    </figure>
  );
}
