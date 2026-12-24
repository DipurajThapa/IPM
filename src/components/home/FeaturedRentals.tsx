"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Bell, Calendar, MapPin } from "lucide-react";

interface PublicListing {
  listing_id: string;
  public_slug: string;
  headline: string;
  monthly_rent_paise: string | number;
  available_from: string;
  complex_name: string;
  locality: string;
  bhk: number;
  furnishing: string;
}

export function FeaturedRentals() {
  const [listings, setListings] = useState<PublicListing[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/v1/listings")
      .then(async (res) => {
        if (!res.ok) return;
        const data = await res.json();
        if (active) setListings((data.listings ?? []).slice(0, 6));
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#5C635A]">
            Featured rental properties
          </p>
          <h2 className="mt-1.5 text-2xl font-bold text-[#262924] lg:text-[32px]">
            Available apartments in Joka
          </h2>
        </div>
        <Link
          href="/rentals"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#262924] px-4 py-2 text-sm font-semibold text-[#262924] hover:bg-[#262924] hover:text-[#F5F3EE]"
        >
          View All Rental Properties
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      {!loaded ? (
        <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-80 animate-pulse rounded-xl border border-[#DDD9D0] bg-[#FFFFFF]" />
          ))}
        </div>
      ) : listings.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-[#DDD9D0] bg-[#FFFFFF] p-8 text-center">
          <Bell className="mx-auto h-8 w-8 text-[#5B7186]" aria-hidden="true" />
          <h3 className="mt-3 text-lg font-semibold text-[#262924]">
            No apartments are currently open for immediate booking
          </h3>
          <p className="mx-auto mt-1.5 max-w-lg text-sm text-[#5C635A]">
            We only publish verified, move-in ready apartments. Register for Joka rental alerts to be notified when the next unit opens.
          </p>
          <Link
            href="/register"
            className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#D4943A] px-5 py-2.5 text-sm font-semibold text-[#1E211D] hover:bg-[#C0822D]"
          >
            Notify me of upcoming rentals
          </Link>
        </div>
      ) : (
        <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {listings.map((item) => (
            <article
              key={item.listing_id}
              className="flex flex-col justify-between overflow-hidden rounded-xl border border-[#DDD9D0] bg-[#FFFFFF] shadow-sm transition-shadow hover:shadow-md"
            >
              <div>
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#EAE6DD]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/images/living-room.jpg"
                    alt={`${item.bhk} BHK apartment in ${item.complex_name}, ${item.locality}`}
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute left-3 top-3 rounded-full bg-[#262924]/90 px-3 py-1 text-xs font-semibold text-[#F5F3EE]">
                    {item.bhk} BHK · {item.furnishing.replace("_", " ")}
                  </span>
                </div>
                <div className="p-5">
                  <p className="flex items-center gap-1 text-xs font-medium text-[#5C635A]">
                    <MapPin className="h-3.5 w-3.5 text-[#5B7186]" aria-hidden="true" />
                    {item.complex_name}, {item.locality}
                  </p>
                  <h3 className="mt-1.5 text-lg font-semibold text-[#262924]">{item.headline}</h3>
                  <div className="mt-3 flex items-baseline justify-between border-t border-[#EAE6DD] pt-3">
                    <p className="font-figures text-lg font-bold text-[#262924]">
                      ₹{Math.round(Number(item.monthly_rent_paise) / 100).toLocaleString("en-IN")}
                      <span className="text-xs font-normal text-[#5C635A]"> / month</span>
                    </p>
                    <span className="inline-flex items-center gap-1 text-xs text-[#3D7A5A]">
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                      From {String(item.available_from).slice(0, 10)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 border-t border-[#EAE6DD] bg-[#F5F3EE]/50 p-4">
                <Link
                  href={`/rentals/${item.public_slug}`}
                  className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-[#262924] px-3 text-xs font-semibold text-[#262924] hover:bg-[#262924] hover:text-[#F5F3EE]"
                >
                  View Details
                </Link>
                <Link
                  href={`/rentals/${item.public_slug}#book-visit`}
                  className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-[#D4943A] px-3 text-xs font-semibold text-[#1E211D] hover:bg-[#C0822D]"
                >
                  Book a Visit
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
