"use client";

import React, { useState } from "react";
import { StatePanel } from "@/components/ui/StatePanel";

export function HeroOwnerForm() {
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [complex, setComplex] = useState("Godrej Seven");
  const [service, setService] = useState("Property Management");
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [leadId, setLeadId] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!fullName.trim() || !phone.trim()) {
      setError("Please enter your full name and mobile number.");
      return;
    }
    if (!consent) {
      setError("Please confirm consent so our Joka team can contact you.");
      return;
    }

    setLoading(true);
    try {
      const idempotencyKey =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? `hero_${crypto.randomUUID()}`
          : `hero_${Date.now()}_${Math.random().toString(36).slice(2)}`;

      const res = await fetch("/api/v1/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idempotencyKey,
          source: "website_owner",
          intent: "owner_management",
          fullName: fullName.trim(),
          phone: phone.trim(),
          locality: "Joka",
          propertySummary: `Complex: ${complex} | Service: ${service}`,
          consentGiven: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? "Could not submit your consultation request.");
      } else {
        setLeadId(data.leadId);
      }
    } catch {
      setError("Network error while submitting your request. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  if (leadId) {
    return (
      <div className="rounded-xl border border-[#DDD9D0] bg-[#FFFFFF] p-6 shadow-md">
        <StatePanel
          state="success"
          title="Consultation Requested"
          description={`Thank you. Your enquiry reference is ${leadId.slice(0, 8).toUpperCase()}. Our Joka desk will call you within business hours.`}
          action={
            <button
              type="button"
              onClick={() => {
                setLeadId("");
                setFullName("");
                setPhone("");
              }}
              className="inline-flex min-h-[40px] items-center rounded-lg border border-[#262924] px-4 text-xs font-semibold text-[#262924] hover:bg-[#EAE6DD]"
            >
              Submit another enquiry
            </button>
          }
        />
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl border border-[#DDD9D0] bg-[#FFFFFF] p-6 text-[#1E211D] shadow-lg"
    >
      <h2 className="text-xl font-semibold text-[#262924]">Let us manage your property</h2>
      <p className="mt-1 text-sm text-[#5C635A]">Tell us about your apartment in Joka.</p>

      {error ? (
        <div role="alert" className="mt-4 rounded-lg border border-[#B5453A]/40 bg-[#F8ECEB] p-3 text-xs font-medium text-[#92352C]">
          {error}
        </div>
      ) : null}

      <div className="mt-4 space-y-3.5">
        <div>
          <label htmlFor="heroFullName" className="block text-xs font-semibold uppercase tracking-wide text-[#5C635A]">
            Full name *
          </label>
          <input
            id="heroFullName"
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Your full name"
            className="mt-1 w-full rounded-lg border border-[#DDD9D0] bg-[#FFFFFF] px-3 py-2.5 text-sm text-[#1E211D]"
          />
        </div>

        <div>
          <label htmlFor="heroPhone" className="block text-xs font-semibold uppercase tracking-wide text-[#5C635A]">
            Mobile number *
          </label>
          <input
            id="heroPhone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+91 98300 00000"
            className="mt-1 w-full rounded-lg border border-[#DDD9D0] bg-[#FFFFFF] px-3 py-2.5 text-sm text-[#1E211D]"
          />
        </div>

        <div>
          <label htmlFor="heroComplex" className="block text-xs font-semibold uppercase tracking-wide text-[#5C635A]">
            Residential complex
          </label>
          <select
            id="heroComplex"
            value={complex}
            onChange={(e) => setComplex(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[#DDD9D0] bg-[#FFFFFF] px-3 py-2.5 text-sm text-[#1E211D]"
          >
            <option value="Godrej Seven">Godrej Seven</option>
            <option value="102">102</option>
            <option value="DTC">DTC</option>
            <option value="Other in Joka">Other complex in Joka</option>
          </select>
        </div>

        <div>
          <label htmlFor="heroService" className="block text-xs font-semibold uppercase tracking-wide text-[#5C635A]">
            Service required
          </label>
          <select
            id="heroService"
            value={service}
            onChange={(e) => setService(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[#DDD9D0] bg-[#FFFFFF] px-3 py-2.5 text-sm text-[#1E211D]"
          >
            <option value="Property Management">Property Management</option>
            <option value="Rental Management">Rental Management</option>
            <option value="Maintenance Coordination">Maintenance Coordination</option>
            <option value="Tenant Support">Tenant Support</option>
          </select>
        </div>

        <label className="flex items-start gap-2.5 pt-1 text-xs text-[#5C635A]">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-[#DDD9D0]"
          />
          <span>I agree to Ibhan Property Management contacting me regarding this property enquiry.</span>
        </label>
      </div>

      <button
        type="submit"
        disabled={loading}
        className="mt-5 min-h-[44px] w-full rounded-lg bg-[#D4943A] px-5 py-2.5 text-sm font-semibold text-[#1E211D] shadow-sm transition-colors duration-150 hover:bg-[#C0822D] disabled:opacity-60"
      >
        {loading ? "Submitting..." : "Request a consultation"}
      </button>
    </form>
  );
}
