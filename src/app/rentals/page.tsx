"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { MapPin, Search } from "lucide-react";
import { StatePanel } from "@/components/ui/StatePanel";

interface PublicListing {
  listing_id: string;
  public_slug: string;
  headline: string;
  description: string;
  monthly_rent_paise: string | number;
  security_deposit_paise: string | number;
  available_from: string;
  complex_name: string;
  locality: string;
  city: string;
  bhk: number;
  carpet_area_sqft: number | null;
  furnishing: string;
}

export default function RentalsPage() {
  const [listings, setListings] = useState<PublicListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [locality, setLocality] = useState("");
  const [bhk, setBhk] = useState("");

  async function fetchListings() {
    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams();
      if (locality.trim()) qs.set("locality", locality.trim());
      if (bhk) qs.set("bhk", bhk);
      const res = await fetch(`/api/v1/listings?${qs.toString()}`);
      if (!res.ok) throw new Error("Failed to load listings");
      const data = await res.json();
      setListings(data.listings ?? []);
    } catch {
      setError("Unable to load rental listings right now.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetch("/api/v1/listings")
      .then(async (res) => {
        if (!active) return;
        if (!res.ok) throw new Error("Failed to load listings");
        const data = await res.json();
        setListings(data.listings ?? []);
      })
      .catch(() => {
        if (active) setError("Unable to load rental listings right now.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 md:flex-row md:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#5C635A]">
            Verified Inventory
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">
            Available Rentals in Joka, Kolkata
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            All apartments pass readiness inspection before listing. Exact unit numbers are shared
            only at confirmed viewings.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void fetchListings();
          }}
          className="flex flex-wrap items-center gap-3"
        >
          <input
            type="text"
            value={locality}
            onChange={(e) => setLocality(e.target.value)}
            placeholder="Locality (e.g. Joka)"
            aria-label="Filter by locality"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#262924] focus:outline-none"
          />
          <select
            value={bhk}
            onChange={(e) => setBhk(e.target.value)}
            aria-label="Filter by BHK"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#262924] focus:outline-none"
          >
            <option value="">Any BHK</option>
            <option value="1">1 BHK</option>
            <option value="2">2 BHK</option>
            <option value="3">3 BHK</option>
          </select>
          <button
            type="submit"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#262924] px-4 py-2 text-sm font-semibold text-[#F5F3EE] hover:bg-[#373B34]"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            Filter
          </button>
        </form>
      </div>

      <div className="mt-8">
        {loading ? (
          <StatePanel state="loading" title="Loading Verified Rentals" />
        ) : error ? (
          <StatePanel state="error" title="Could Not Load Rentals" description={error} />
        ) : listings.length === 0 ? (
          <StatePanel
            state="empty"
            title="No Approved Rentals Currently Published"
            description="New apartments are published after readiness inspection and owner sign-off. Submit a tenant enquiry to be notified."
            action={
              <Link
                href="/contact"
                className="inline-flex min-h-[44px] items-center rounded-lg bg-[#262924] px-4 py-2 text-sm font-semibold text-[#F5F3EE]"
              >
                Register tenant interest
              </Link>
            }
          />
        ) : (
          <div className="grid gap-6 md:grid-cols-3">
            {listings.map((item) => (
              <article
                key={item.listing_id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                      FOR RENT
                    </span>
                    <span className="text-xs font-medium text-slate-500">
                      {item.bhk} BHK · {item.furnishing.replace("_", " ")}
                    </span>
                  </div>
                  <h2 className="mt-3 text-lg font-bold text-slate-900">{item.headline}</h2>
                  <p className="mt-1 flex items-center gap-1 text-xs text-slate-600">
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    {item.complex_name}, {item.locality}, {item.city}
                  </p>
                  <p className="mt-3 line-clamp-2 text-sm text-slate-600">{item.description}</p>
                </div>
                <div className="mt-5 border-t border-slate-100 pt-4 flex items-center justify-between">
                  <div>
                    <p className="text-lg font-bold text-[#262924]">
                      ₹{(Number(item.monthly_rent_paise) / 100).toLocaleString("en-IN")}
                      <span className="text-xs font-normal text-slate-500">/mo</span>
                    </p>
                    <p className="text-xs text-slate-500">
                      Deposit: ₹{(Number(item.security_deposit_paise) / 100).toLocaleString("en-IN")}
                    </p>
                  </div>
                  <Link
                    href={`/rentals/${item.public_slug}`}
                    className="rounded-lg border border-[#262924] px-3 py-1.5 text-xs font-semibold text-[#262924] hover:bg-[#262924] hover:text-white"
                  >
                    View &amp; Apply
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
