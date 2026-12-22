"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { X, Plus, Check } from "lucide-react";
import { Seal } from "@/components/workspace/Seal";
import { useQueryClient } from "@tanstack/react-query";

export interface WorkspaceItem {
  id: string;
  name: string;
  slug: string;
  seal_hue: number;
  role: string;
  plan: string;
}

interface WorkspaceSwitcherProps {
  currentSlug: string;
  workspaces: WorkspaceItem[];
  isOpen: boolean;
  onClose: () => void;
}

export function WorkspaceSwitcher({
  currentSlug,
  workspaces,
  isOpen,
  onClose,
}: WorkspaceSwitcherProps) {
  const router = useRouter();
  const queryClient = useQueryClient();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSwitch = (slug: string) => {
    if (slug === currentSlug) {
      onClose();
      return;
    }
    // Cross-tenant cache purge rule (AppFlow §4 / Design §6.2)
    // RLS cannot protect you from stale data that is already in browser cache!
    queryClient.removeQueries({ queryKey: ["ws"] });
    onClose();
    router.push(`/w/${slug}`);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Workspace Switcher"
      className="fixed inset-0 z-50 flex items-start justify-start"
    >
      {/* Dimmed backdrop */}
      <div
        className="fixed inset-0 bg-black/40 transition-opacity"
        onClick={onClose}
      />

      {/* Switcher Panel sliding from rail */}
      <div className="relative z-10 w-96 max-w-full bg-white border-r border-[#DFE3E8] shadow-2xl h-full flex flex-col pt-4 pb-6 px-6">
        <div className="flex items-center justify-between pb-4 border-b border-[#DFE3E8]">
          <h2 className="font-serif-institution font-semibold text-lg text-[#15181B]">
            Your Workspaces
          </h2>
          <button
            onClick={onClose}
            aria-label="Close switcher"
            className="p-1 rounded-sm text-[#6E7A85] hover:text-[#15181B] hover:bg-[#F1F3F5] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#DFE3E8] py-2">
          {workspaces.map((w) => {
            const isCurrent = w.slug === currentSlug;
            return (
              <button
                key={w.id}
                onClick={() => handleSwitch(w.slug)}
                className={`w-full flex items-center justify-between py-3.5 px-3 rounded-sm transition-colors text-left group cursor-pointer ${
                  isCurrent ? "bg-[#F1F3F5]" : "hover:bg-[#FAFBFC]"
                }`}
              >
                <div className="flex items-center space-x-3.5">
                  <Seal name={w.name} hue={w.seal_hue} size={38 as any} />
                  <div>
                    <div className="flex items-center space-x-2">
                      <span className="font-serif-institution font-semibold text-sm text-[#15181B]">
                        {w.name}
                      </span>
                      {isCurrent && (
                        <span className="text-[10px] px-1.5 py-0.2 bg-[#DFE3E8] text-[#414B54] rounded-sm font-medium">
                          Current
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[#6E7A85] mt-0.5">
                      <span className="capitalize">{w.role}</span> &middot;{" "}
                      <span className="capitalize">{w.plan} Plan</span>
                    </div>
                  </div>
                </div>

                {isCurrent && <Check className="w-4 h-4 text-[#15181B]" />}
              </button>
            );
          })}
        </div>

        <div className="pt-4 border-t border-[#DFE3E8]">
          <Link
            href="/onboarding"
            onClick={onClose}
            className="w-full flex items-center justify-center space-x-2 py-2.5 px-4 bg-[#F1F3F5] hover:bg-[#DFE3E8] text-[#15181B] text-xs font-medium rounded-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Create a workspace</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
