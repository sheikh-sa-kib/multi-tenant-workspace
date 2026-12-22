import React from "react";
import clsx from "clsx";

export const TENANT_HUES = [
  { hue: 0, name: "slate", hex: "#2F4858", ink: "#F6F8F9" },
  { hue: 1, name: "moss", hex: "#3A5A40", ink: "#F6F8F9" },
  { hue: 2, name: "clay", hex: "#5C4742", ink: "#F6F8F9" },
  { hue: 3, name: "aubergine", hex: "#44355B", ink: "#F6F8F9" },
  { hue: 4, name: "teal", hex: "#1F4E5F", ink: "#F6F8F9" },
  { hue: 5, name: "chestnut", hex: "#6B4226", ink: "#F6F8F9" },
  { hue: 6, name: "indigo", hex: "#3D4C7C", ink: "#F6F8F9" },
  { hue: 7, name: "olive", hex: "#52503A", ink: "#F6F8F9" },
  { hue: 8, name: "plum", hex: "#6A3453", ink: "#F6F8F9" },
  { hue: 9, name: "pine", hex: "#2E5E4E", ink: "#F6F8F9" },
  { hue: 10, name: "amber-dark", hex: "#7A4A1E", ink: "#F6F8F9" },
  { hue: 11, name: "graphite", hex: "#3C4043", ink: "#F6F8F9" },
] as const;

export function getTenantHue(index: number) {
  const safeIndex = Math.abs(index) % TENANT_HUES.length;
  return TENANT_HUES[safeIndex];
}

export function getMonogram(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "Q";
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export interface SealProps {
  name?: string;
  hue?: number;
  workspace?: {
    id?: string;
    name: string;
    seal_hue?: number;
    hue?: number;
  };
  size?: 20 | 28 | 48 | 64 | "sm" | "md" | "lg";
  className?: string;
}

export function Seal({
  name: directName,
  hue: directHue,
  workspace,
  size = 48,
  className,
}: SealProps) {
  const finalName = directName || workspace?.name || "Workspace";
  const finalHue =
    directHue !== undefined
      ? directHue
      : workspace?.seal_hue !== undefined
        ? workspace.seal_hue
        : workspace?.hue !== undefined
          ? workspace.hue
          : 0;

  const tenantColor = getTenantHue(finalHue);
  const monogram = getMonogram(finalName);

  const numericSize: 20 | 28 | 48 | 64 =
    size === "sm"
      ? 28
      : size === "md"
        ? 48
        : size === "lg"
          ? 64
          : (size as 20 | 28 | 48 | 64);

  const sizeStyles = {
    20: { width: 20, height: 20, fontSize: "10px", borderRadius: "3px" },
    28: { width: 28, height: 28, fontSize: "12px", borderRadius: "4px" },
    48: { width: 48, height: 48, fontSize: "18px", borderRadius: "8px" },
    64: { width: 64, height: 64, fontSize: "24px", borderRadius: "10px" },
  }[numericSize] || { width: 48, height: 48, fontSize: "18px", borderRadius: "8px" };

  return (
    <div
      aria-hidden="true"
      className={clsx(
        "seal-plate select-none flex items-center justify-center font-serif-institution font-semibold tracking-tight transition-transform duration-180",
        className
      )}
      style={{
        width: sizeStyles.width,
        height: sizeStyles.height,
        fontSize: sizeStyles.fontSize,
        borderRadius: sizeStyles.borderRadius,
        backgroundColor: tenantColor.hex,
        color: tenantColor.ink,
      }}
    >
      {monogram}
    </div>
  );
}
