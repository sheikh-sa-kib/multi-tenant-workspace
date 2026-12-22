"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

interface FinishingUpPollProps {
  slug: string;
  expectedPlan?: string;
  currentPlan: string;
}

export function FinishingUpPoll({ expectedPlan, currentPlan }: FinishingUpPollProps) {
  const router = useRouter();
  const [secondsElapsed, setSecondsElapsed] = useState(0);
  const [status, setStatus] = useState<"polling" | "success" | "timeout">("polling");

  useEffect(() => {
    // If the plan has already updated, transition to success immediately
    if (expectedPlan && currentPlan === expectedPlan) {
      setStatus("success");
      return;
    }

    const interval = setInterval(() => {
      setSecondsElapsed((prev) => {
        const next = prev + 1;
        if (next >= 20) {
          clearInterval(interval);
          setStatus("timeout");
        } else {
          // Revalidate page data
          router.refresh();
        }
        return next;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [router, expectedPlan, currentPlan]);

  // Check if plan updated while polling
  useEffect(() => {
    if (expectedPlan && currentPlan === expectedPlan && status === "polling") {
      setStatus("success");
    }
  }, [currentPlan, expectedPlan, status]);

  if (status === "success") {
    return (
      <div className="p-4 bg-[var(--color-floor-2)] border border-[var(--status-ok)]/30 rounded-[var(--radius-sm)] mb-6 animate-in fade-in duration-200">
        <p className="font-serif text-base font-semibold text-[var(--status-ok)]">
          You&apos;re on {currentPlan.charAt(0).toUpperCase() + currentPlan.slice(1)}.
        </p>
        <p className="text-xs text-[var(--color-ink-2)] mt-0.5">
          Your entitlements and quotas have been updated.
        </p>
      </div>
    );
  }

  if (status === "timeout") {
    return (
      <div className="p-4 bg-[var(--color-floor-2)] border border-[var(--color-rule)] rounded-[var(--radius-sm)] mb-6 space-y-2">
        <p className="font-serif text-sm font-semibold text-[var(--color-ink)]">
          Payment received. Your plan will update shortly.
        </p>
        <p className="text-xs text-[var(--color-ink-2)]">
          We are waiting for the final confirmation from Stripe. You may continue working or manually refresh.
        </p>
        <div className="flex gap-3 pt-1">
          <button
            type="button"
            onClick={() => router.refresh()}
            className="text-xs font-medium text-[var(--color-ink)] underline cursor-pointer"
          >
            Refresh statement
          </button>
          <a
            href="mailto:support@quarters.test"
            className="text-xs text-[var(--color-ink-3)] hover:underline"
          >
            Contact support
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 bg-[var(--color-floor-2)] border border-[var(--color-rule)] rounded-[var(--radius-sm)] mb-6 space-y-2">
      <div className="flex items-center justify-between">
        <p className="font-serif text-sm font-medium text-[var(--color-ink)]">
          Finishing up…
        </p>
        <span className="text-[11px] font-mono text-[var(--color-ink-3)]">
          {secondsElapsed}s
        </span>
      </div>
      {/* 2px sweeping rule per Design §11 */}
      <div className="w-full h-0.5 bg-[var(--color-rule)] overflow-hidden relative rounded-full">
        <div className="h-full bg-[var(--color-ink)] w-1/3 absolute animate-[shimmer_1.2s_infinite]" />
      </div>
      <p className="text-[11px] text-[var(--color-ink-3)]">
        Verifying payment and applying entitlements to your workspace...
      </p>
    </div>
  );
}
