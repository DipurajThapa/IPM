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
    <figure className="card reveal p-6 sm:p-9">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-2 border-b-2 border-roof pb-4">
        <span className="text-xl font-bold">Your flat in March: sample report</span>
        <span className="text-[15px] text-muted">Example with made-up figures</span>
      </figcaption>
      <dl className="lg:grid lg:grid-cols-5 lg:divide-x lg:divide-line">
        {ROWS.map(([label, value]) => (
          <div key={label} className="grid gap-1 border-b border-line py-4 last:border-0 last:pb-0 sm:grid-cols-[120px_1fr] lg:block lg:border-0 lg:px-4 lg:pb-0 lg:pt-5 lg:text-center">
            <dt className="font-semibold">{label}</dt>
            <dd className="text-muted">{value}</dd>
          </div>
        ))}
      </dl>
    </figure>
  );
}
