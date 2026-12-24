"use client";

import React, { useState } from "react";
import { StatePanel } from "@/components/ui/StatePanel";

interface EnquiryFormProps {
  source: "website_owner" | "website_tenant" | "website_vendor" | "website_contact";
  intent: "owner_management" | "rent_out" | "tenant_enquiry" | "vendor_empanelment" | "general";
  title: string;
  subtitle: string;
  showPropertySummary?: boolean;
}

export function EnquiryForm({
  source,
  intent,
  title,
  subtitle,
  showPropertySummary = false,
}: EnquiryFormProps) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [locality, setLocality] = useState("Joka, Kolkata");
  const [propertySummary, setPropertySummary] = useState("");
  const [notes, setNotes] = useState("");
  const [consentGiven, setConsentGiven] = useState(false);
  const [status, setStatus] = useState<"idle" | "submitting" | "success" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const [leadId, setLeadId] = useState("");
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus("submitting");
    setErrorMsg("");

    try {
      const res = await fetch("/api/v1/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idempotencyKey,
          source,
          intent,
          fullName,
          email: email || null,
          phone: phone || null,
          locality: locality || null,
          propertySummary: showPropertySummary ? propertySummary || null : null,
          notes: notes || null,
          consentGiven,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setStatus("error");
        setErrorMsg(data?.error?.message ?? "Unable to submit your enquiry.");
        return;
      }
      setLeadId(data.leadId);
      setStatus("success");
    } catch {
      setStatus("error");
      setErrorMsg("Network error. Please try again.");
    }
  }

  if (status === "success") {
    return (
      <StatePanel
        state="success"
        title="Enquiry Received"
        description={`Reference ID: ${leadId}. Our Joka operations desk will review and reach out shortly.`}
      />
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl border border-[#DDD9D0] bg-[#FFFFFF] p-6 shadow-[0_1px_2px_rgba(38,41,36,0.05)] sm:p-8"
      noValidate
    >
      <h2 className="text-xl font-semibold text-[#262924]">{title}</h2>
      <p className="mt-1 text-sm text-[#5C635A]">{subtitle}</p>

      {status === "error" ? (
        <div className="mt-4">
          <StatePanel state="error" title="Submission Failed" description={errorMsg} />
        </div>
      ) : null}

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="fullName" className="block text-sm font-medium text-slate-800">
            Full Name <span className="text-red-600">*</span>
          </label>
          <input
            id="fullName"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#262924] focus:outline-none focus:ring-1 focus:ring-[#262924]"
            placeholder="e.g., Anirban Chatterjee"
          />
        </div>

        <div>
          <label htmlFor="email" className="block text-sm font-medium text-slate-800">
            Email Address
          </label>
          <input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#262924] focus:outline-none focus:ring-1 focus:ring-[#262924]"
            placeholder="name@example.com"
          />
        </div>

        <div>
          <label htmlFor="phone" className="block text-sm font-medium text-slate-800">
            Phone Number
          </label>
          <input
            id="phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#262924] focus:outline-none focus:ring-1 focus:ring-[#262924]"
            placeholder="+91 98XXXXXXXX"
          />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="locality" className="block text-sm font-medium text-slate-800">
            Locality / Complex
          </label>
          <input
            id="locality"
            value={locality}
            onChange={(e) => setLocality(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#262924] focus:outline-none focus:ring-1 focus:ring-[#262924]"
          />
        </div>

        {showPropertySummary ? (
          <div className="sm:col-span-2">
            <label htmlFor="propertySummary" className="block text-sm font-medium text-slate-800">
              Apartment Summary (BHK, Complex, Current Status)
            </label>
            <input
              id="propertySummary"
              value={propertySummary}
              onChange={(e) => setPropertySummary(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#262924] focus:outline-none focus:ring-1 focus:ring-[#262924]"
              placeholder="e.g., 2 BHK semi-furnished, vacant"
            />
          </div>
        ) : null}

        <div className="sm:col-span-2">
          <label htmlFor="notes" className="block text-sm font-medium text-slate-800">
            Notes
          </label>
          <textarea
            id="notes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#262924] focus:outline-none focus:ring-1 focus:ring-[#262924]"
            placeholder="Share preferred callback time or specific requirements."
          />
        </div>

        <div className="sm:col-span-2 flex items-start gap-2.5">
          <input
            id="consent"
            type="checkbox"
            checked={consentGiven}
            onChange={(e) => setConsentGiven(e.target.checked)}
            className="mt-1 h-4 w-4 rounded border-slate-300 text-[#262924] focus:ring-[#262924]"
          />
          <label htmlFor="consent" className="text-xs leading-relaxed text-slate-600">
            I consent to Ibhan Property Management storing my contact details and enquiry for
            service qualification in accordance with the Privacy Policy.
          </label>
        </div>
      </div>

      <button
        type="submit"
        disabled={status === "submitting"}
        className="mt-6 min-h-[44px] w-full rounded-lg bg-[#D4943A] px-5 py-2.5 text-sm font-semibold text-[#1E211D] shadow-sm transition-colors duration-150 hover:bg-[#C0822D] disabled:opacity-60"
      >
        {status === "submitting" ? "Sending..." : "Send request"}
      </button>
    </form>
  );
}
