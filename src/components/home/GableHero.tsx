import Image from "next/image";

/** The house from the logo at full size: a photo under a green roof. */
export function GableHero() {
  return (
    <div className="relative mx-auto w-full max-w-[470px]">
      <div className="relative aspect-[4/5]">
        <Image
          src="/images/inspector.webp"
          alt="Ibhan inspector photographing an empty flat, holding a set of labelled keys"
          fill
          priority
          sizes="(max-width: 1023px) 92vw, 470px"
          className="gable-photo object-cover"
        />
        <svg viewBox="0 0 100 125" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true">
          <path d="M0 30 50 0l50 30v9L50 8.6 0 39z" fill="#536B58" />
        </svg>
      </div>
      <figure className="absolute bottom-5 left-0 w-[250px] rounded-md bg-white p-4 text-ink shadow-[0_10px_30px_rgba(24,38,28,0.28)] sm:-left-10">
        <figcaption className="text-sm font-semibold text-roof">Example of a visit note</figcaption>
        <p className="mt-1.5 text-[15px] leading-snug">
          Opened the windows, ran every tap and flush. No damp. Meter photographed. 14 photos attached.
        </p>
      </figure>
    </div>
  );
}
