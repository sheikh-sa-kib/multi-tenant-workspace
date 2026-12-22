"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Seal } from "@/components/workspace/Seal";
import { WorkspaceSwitcher, WorkspaceItem } from "@/components/workspace/WorkspaceSwitcher";
import { LogOut, Layers } from "lucide-react";
import { signOut } from "@/actions/auth";

interface RailProps {
  currentWorkspace: {
    id: string;
    name: string;
    slug: string;
    seal_hue: number;
    plan: string;
    role: string;
  };
  otherWorkspaces: WorkspaceItem[];
  user: {
    email?: string;
  };
}

export function Rail({ currentWorkspace, otherWorkspaces, user }: RailProps) {
  const [switcherOpen, setSwitcherOpen] = useState(false);

  const allWorkspaces: WorkspaceItem[] = [
    {
      id: currentWorkspace.id,
      name: currentWorkspace.name,
      slug: currentWorkspace.slug,
      seal_hue: currentWorkspace.seal_hue,
      role: currentWorkspace.role,
      plan: currentWorkspace.plan,
    },
    ...otherWorkspaces,
  ];

  return (
    <>
      <aside
        aria-label="Workspace Navigation Rail"
        className="w-[72px] bg-[#15181B] flex flex-col items-center py-5 shrink-0 border-r border-[#2F4858]/30 min-h-screen z-20 select-none"
      >
        {/* Top: Active Workspace Seal (48px) */}
        <div className="relative group mb-6">
          <button
            onClick={() => setSwitcherOpen(true)}
            title={`${currentWorkspace.name} (${currentWorkspace.role}) — Click to switch`}
            className="cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#1B54D6] rounded-md transition-transform hover:scale-105 active:scale-95"
          >
            <Seal
              name={currentWorkspace.name}
              hue={currentWorkspace.seal_hue}
              size={48}
            />
          </button>
        </div>

        {/* Middle: Other Workspaces' Seals (28px, desaturated until hovered) */}
        <div className="flex-1 flex flex-col items-center space-y-3.5 overflow-y-auto w-full px-2 py-2">
          {otherWorkspaces.slice(0, 6).map((ws) => (
            <Link
              key={ws.id}
              href={`/w/${ws.slug}`}
              title={`${ws.name} (${ws.role})`}
              className="cursor-pointer opacity-50 hover:opacity-100 transition-opacity hover:scale-110 duration-150 focus:outline-none focus:ring-2 focus:ring-[#1B54D6] rounded-xs"
            >
              <Seal name={ws.name} hue={ws.seal_hue} size={28} />
            </Link>
          ))}

          {/* Quick switcher button */}
          <button
            onClick={() => setSwitcherOpen(true)}
            title="All Workspaces"
            className="w-7 h-7 rounded-sm border border-[#414B54] flex items-center justify-center text-[#6E7A85] hover:text-white hover:border-white transition-colors cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Bottom: User avatar initials & Sign Out */}
        <div className="pt-4 border-t border-[#414B54]/40 flex flex-col items-center space-y-3">
          <div
            title={user.email}
            className="w-8 h-8 rounded-full bg-[#414B54] text-[#F6F8F9] text-xs font-semibold flex items-center justify-center font-serif-institution"
          >
            {user.email ? user.email.slice(0, 2).toUpperCase() : "U"}
          </div>

          <form action={signOut}>
            <button
              type="submit"
              title="Sign Out"
              className="p-1.5 text-[#6E7A85] hover:text-red-400 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </form>
        </div>
      </aside>

      <WorkspaceSwitcher
        currentSlug={currentWorkspace.slug}
        workspaces={allWorkspaces}
        isOpen={switcherOpen}
        onClose={() => setSwitcherOpen(false)}
      />
    </>
  );
}
