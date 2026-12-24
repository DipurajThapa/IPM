import Link from "next/link";
import { ArrowRight, Building2, Home, KeyRound } from "lucide-react";

export default function RegisterPage() {
  return (
    <div className="mx-auto max-w-[1000px] px-4 py-14 sm:px-6 lg:py-20">
      <div className="max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#5C635A]">
          Get Started with Ibhan
        </p>
        <h1 className="mt-2 text-3xl font-bold text-[#262924] lg:text-4xl">
          Choose your journey in Joka
        </h1>
        <p className="mt-3 text-base text-[#5C635A]">
          Portal accounts are issued after ownership or rental verification to keep property
          documents and resident records secure. Select how you would like to begin.
        </p>
      </div>

      <div className="mt-10 grid gap-6 md:grid-cols-2">
        <div className="flex flex-col justify-between rounded-2xl border border-[#DDD9D0] bg-[#FFFFFF] p-7 shadow-sm">
          <div>
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#EAE6DD] text-[#262924]">
              <Building2 className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="mt-5 text-xl font-bold text-[#262924]">I own a property</h2>
            <p className="mt-2 text-sm leading-relaxed text-[#5C635A]">
              Request an owner onboarding consultation for your apartment in Godrej Seven, 102, DTC,
              or nearby Joka complexes.
            </p>
          </div>
          <div className="mt-6 space-y-2.5">
            <Link
              href="/rent-out"
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#D4943A] px-5 text-sm font-semibold text-[#1E211D] hover:bg-[#C0822D]"
            >
              Start Owner Onboarding
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/property-management"
              className="inline-flex min-h-[40px] w-full items-center justify-center text-xs font-semibold text-[#3D5266] hover:underline"
            >
              Review property management services
            </Link>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-[#DDD9D0] bg-[#FFFFFF] p-7 shadow-sm">
          <div>
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#EAE6DD] text-[#262924]">
              <Home className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="mt-5 text-xl font-bold text-[#262924]">I am looking for a home</h2>
            <p className="mt-2 text-sm leading-relaxed text-[#5C635A]">
              Browse verified rental apartments in Joka, book an accompanied visit, or submit a
              rental application online.
            </p>
          </div>
          <div className="mt-6 space-y-2.5">
            <Link
              href="/rentals"
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#262924] px-5 text-sm font-semibold text-[#F5F3EE] hover:bg-[#373B34]"
            >
              Explore Available Rentals
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/contact"
              className="inline-flex min-h-[40px] w-full items-center justify-center text-xs font-semibold text-[#3D5266] hover:underline"
            >
              Register for new Joka listing alerts
            </Link>
          </div>
        </div>
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#DDD9D0] bg-[#EAE6DD] px-6 py-4">
        <div className="flex items-center gap-3">
          <KeyRound className="h-5 w-5 text-[#262924]" aria-hidden="true" />
          <p className="text-sm text-[#1E211D]">
            Already received an invitation link or have an active portal account?
          </p>
        </div>
        <div className="flex gap-3">
          <Link
            href="/accept-invite"
            className="inline-flex min-h-[40px] items-center rounded-lg border border-[#262924] px-4 text-xs font-semibold text-[#262924] hover:bg-[#FFFFFF]"
          >
            Accept Invitation
          </Link>
          <Link
            href="/account"
            className="inline-flex min-h-[40px] items-center rounded-lg bg-[#262924] px-4 text-xs font-semibold text-[#F5F3EE]"
          >
            Portal Login
          </Link>
        </div>
      </div>
    </div>
  );
}
