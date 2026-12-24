"use client";

import React, { use, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Calendar, CheckCircle2, MapPin } from "lucide-react";
import { StatePanel } from "@/components/ui/StatePanel";

interface ListingDetail {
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

export default function ListingDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const [listing, setListing] = useState<ListingDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Viewing form
  const [viewName, setViewName] = useState("");
  const [viewEmail, setViewEmail] = useState("");
  const [viewStart, setViewStart] = useState("2027-01-05T10:00");
  const [viewStatus, setViewStatus] = useState<{ type: "idle" | "ok" | "err"; msg?: string }>({ type: "idle" });

  // Application form
  const [appName, setAppName] = useState("");
  const [appEmail, setAppEmail] = useState("");
  const [appPhone, setAppPhone] = useState("");
  const [appMoveIn, setAppMoveIn] = useState("2027-01-10");
  const [appConsent, setAppConsent] = useState(false);
  const [appStatus, setAppStatus] = useState<{ type: "idle" | "ok" | "err"; msg?: string }>({ type: "idle" });

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`/api/v1/listings/${encodeURIComponent(slug)}`);
        if (!res.ok) {
          setError("This rental listing is no longer available or has been reserved.");
          return;
        }
        const data = await res.json();
        setListing(data.listing);
      } catch {
        setError("Unable to load listing details.");
      } finally {
        setLoading(false);
      }
    })();
  }, [slug]);

  async function handleBookViewing(e: React.FormEvent) {
    e.preventDefault();
    if (!listing) return;
    setViewStatus({ type: "idle" });
    const startIso = new Date(viewStart).toISOString();
    const endIso = new Date(new Date(viewStart).getTime() + 60 * 60 * 1000).toISOString();

    const res = await fetch("/api/v1/appointments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        listingId: listing.listing_id,
        appointmentType: "viewing",
        fullName: viewName,
        email: viewEmail,
        startAt: startIso,
        endAt: endIso,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setViewStatus({ type: "err", msg: data?.error?.message ?? "Unable to schedule viewing." });
      return;
    }
    setViewStatus({ type: "ok", msg: `Viewing scheduled (Ref: ${data.appointmentId.slice(0, 8)}).` });
  }

  async function handleApply(e: React.FormEvent) {
    e.preventDefault();
    if (!listing) return;
    setAppStatus({ type: "idle" });

    const res = await fetch("/api/v1/applications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        listingId: listing.listing_id,
        fullName: appName,
        email: appEmail,
        phone: appPhone || undefined,
        proposedRentPaise: Number(listing.monthly_rent_paise),
        proposedMoveIn: appMoveIn,
        consentGiven: appConsent,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setAppStatus({ type: "err", msg: data?.error?.message ?? "Unable to submit application." });
      return;
    }
    setAppStatus({ type: "ok", msg: `Application submitted (Ref: ${data.applicationId.slice(0, 8)}).` });
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16">
        <StatePanel state="loading" title="Loading Rental Details" />
      </div>
    );
  }

  if (error || !listing) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <StatePanel
          state="empty"
          title="Listing Unavailable"
          description={error}
          action={
            <Link href="/rentals" className="inline-block rounded-lg bg-[#0b1f3a] px-4 py-2 text-sm font-semibold text-white">
              Back to Rentals
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <Link href="/rentals" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[#0b1f3a]">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to Approved Rentals
      </Link>

      <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
              APPROVED FOR RENT
            </span>
            <h1 className="mt-3 text-3xl font-bold text-slate-900">{listing.headline}</h1>
            <p className="mt-2 flex items-center gap-1.5 text-sm text-slate-600">
              <MapPin className="h-4 w-4" aria-hidden="true" />
              {listing.complex_name}, {listing.locality}, {listing.city}
            </p>
          </div>
          <div className="rounded-xl bg-[#f4f7fb] px-5 py-4 text-right">
            <p className="text-2xl font-bold text-[#0b1f3a]">
              ₹{(Number(listing.monthly_rent_paise) / 100).toLocaleString("en-IN")}
              <span className="text-sm font-normal text-slate-500">/mo</span>
            </p>
            <p className="text-xs text-slate-600">
              Security Deposit: ₹{(Number(listing.security_deposit_paise) / 100).toLocaleString("en-IN")}
            </p>
          </div>
        </div>

        <div className="mt-6 grid gap-4 border-y border-slate-100 py-4 text-sm sm:grid-cols-3">
          <div><span className="text-slate-500">Configuration:</span> <strong>{listing.bhk} BHK</strong></div>
          <div><span className="text-slate-500">Furnishing:</span> <strong>{listing.furnishing.replace("_", " ")}</strong></div>
          <div><span className="text-slate-500">Available From:</span> <strong>{String(listing.available_from).slice(0, 10)}</strong></div>
        </div>

        <p className="mt-5 text-sm leading-relaxed text-slate-700">{listing.description}</p>
        <p className="mt-2 text-xs text-slate-500">
          Privacy notice: Exact unit number and owner contact are withheld from public viewings and shared only with verified attendees.
        </p>
      </div>

      <div className="mt-8 grid gap-8 md:grid-cols-2">
        <form onSubmit={handleBookViewing} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <Calendar className="h-5 w-5 text-[#0b1f3a]" aria-hidden="true" /> Book a Viewing
          </h2>
          {viewStatus.type === "ok" ? (
            <div className="mt-3"><StatePanel state="success" title="Viewing Confirmed" description={viewStatus.msg} /></div>
          ) : viewStatus.type === "err" ? (
            <div className="mt-3"><StatePanel state="error" title="Slot Unavailable" description={viewStatus.msg} /></div>
          ) : null}
          <div className="mt-4 space-y-3">
            <input required placeholder="Full Name" value={viewName} onChange={(e) => setViewName(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <input required type="email" placeholder="Email" value={viewEmail} onChange={(e) => setViewEmail(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <input required type="datetime-local" value={viewStart} onChange={(e) => setViewStart(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <button type="submit" className="mt-4 w-full rounded-lg border border-[#0b1f3a] py-2.5 text-sm font-semibold text-[#0b1f3a] hover:bg-[#0b1f3a] hover:text-white">
            Schedule Viewing
          </button>
        </form>

        <form onSubmit={handleApply} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <CheckCircle2 className="h-5 w-5 text-[#0b1f3a]" aria-hidden="true" /> Submit Rental Application
          </h2>
          {appStatus.type === "ok" ? (
            <div className="mt-3"><StatePanel state="success" title="Application Submitted" description={appStatus.msg} /></div>
          ) : appStatus.type === "err" ? (
            <div className="mt-3"><StatePanel state="error" title="Application Error" description={appStatus.msg} /></div>
          ) : null}
          <div className="mt-4 space-y-3">
            <input required placeholder="Full Name" value={appName} onChange={(e) => setAppName(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <input required type="email" placeholder="Email" value={appEmail} onChange={(e) => setAppEmail(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <input placeholder="Phone (+91...)" value={appPhone} onChange={(e) => setAppPhone(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <input required type="date" value={appMoveIn} onChange={(e) => setAppMoveIn(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <label className="flex items-start gap-2 text-xs text-slate-600">
              <input type="checkbox" checked={appConsent} onChange={(e) => setAppConsent(e.target.checked)} className="mt-0.5" />
              I consent to verification checks for this rental application.
            </label>
          </div>
          <button type="submit" className="mt-4 w-full rounded-lg bg-[#0b1f3a] py-2.5 text-sm font-semibold text-white hover:bg-[#132f54]">
            Submit Application
          </button>
        </form>
      </div>
    </div>
  );
}
