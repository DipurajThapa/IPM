"use client";

import React, { useState } from "react";

const TOPICS = [
  "New rental listings",
  "Joka property market updates",
  "Property management tips",
  "Residential community updates",
];

export function NewsletterSection() {
  const [email, setEmail] = useState("");
  const [selectedTopics, setSelectedTopics] = useState<string[]>([
    "New rental listings",
    "Joka property market updates",
  ]);
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [subscribed, setSubscribed] = useState(false);

  function toggleTopic(topic: string) {
    setSelectedTopics((prev) =>
      prev.includes(topic) ? prev.filter((t) => t !== topic) : [...prev, topic]
    );
  }

  async function handleSubscribe(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!email.trim()) {
      setError("Please enter your email address.");
      return;
    }
    if (!consent) {
      setError("Please confirm permission to receive email updates.");
      return;
    }

    setLoading(true);
    try {
      const idempotencyKey =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? `news_${crypto.randomUUID()}`
          : `news_${Date.now()}_${Math.random().toString(36).slice(2)}`;

      const res = await fetch("/api/v1/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idempotencyKey,
          source: "website_contact",
          intent: "general",
          fullName: "Newsletter Subscriber",
          email: email.trim(),
          locality: "Joka",
          notes: `Newsletter topics: ${selectedTopics.join(", ") || "All updates"}`,
          consentGiven: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? "Subscription failed. Please check your email.");
      } else {
        setSubscribed(true);
      }
    } catch {
      setError("Network error while subscribing. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="bg-[#3D5266] py-14 text-[#F5F3EE]">
      <div className="mx-auto grid max-w-[1200px] items-center gap-8 px-4 sm:px-6 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#EEF1F4]">
            Joka Updates
          </p>
          <h2 className="mt-1.5 text-2xl font-bold text-[#F5F3EE]">
            Stay informed on Joka rentals and property care
          </h2>
          <p className="mt-2 text-sm text-[#EEF1F4]">
            Select the updates you want. No spam, and you can opt out anytime.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {TOPICS.map((topic) => {
              const checked = selectedTopics.includes(topic);
              return (
                <button
                  key={topic}
                  type="button"
                  aria-pressed={checked}
                  onClick={() => toggleTopic(topic)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                    checked
                      ? "border-[#D4943A] bg-[#D4943A] text-[#1E211D]"
                      : "border-[#EEF1F4]/40 bg-transparent text-[#F5F3EE] hover:border-[#F5F3EE]"
                  }`}
                >
                  {topic}
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-6">
          {subscribed ? (
            <div className="rounded-xl bg-[#262924]/50 p-5 text-sm text-[#F5F3EE]">
              <p className="font-semibold">You are subscribed.</p>
              <p className="mt-1 text-xs text-[#EEF1F4]">
                We have recorded your preferences for {email}.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubscribe} className="rounded-xl bg-[#262924]/35 p-5">
              {error ? (
                <p role="alert" className="mb-3 rounded-lg bg-[#F8ECEB] px-3 py-2 text-xs font-medium text-[#92352C]">
                  {error}
                </p>
              ) : null}
              <div className="flex flex-col gap-3 sm:flex-row">
                <label htmlFor="newsletterEmail" className="sr-only">
                  Email address
                </label>
                <input
                  id="newsletterEmail"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="min-h-[44px] flex-1 rounded-lg border border-[#DDD9D0] bg-[#FFFFFF] px-3.5 text-sm text-[#1E211D]"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="min-h-[44px] shrink-0 rounded-lg bg-[#D4943A] px-5 text-sm font-semibold text-[#1E211D] hover:bg-[#C0822D] disabled:opacity-60"
                >
                  {loading ? "Subscribing..." : "Subscribe"}
                </button>
              </div>
              <label className="mt-3 flex items-start gap-2 text-xs text-[#EEF1F4]">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-[#DDD9D0]"
                />
                <span>I consent to receiving selected Joka property updates by email.</span>
              </label>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
