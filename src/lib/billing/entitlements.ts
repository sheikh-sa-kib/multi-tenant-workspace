// src/lib/billing/entitlements.ts
// Billing state -> capability mapping (TechSpec §10)

export type SubscriptionStatus =
  | "trialing"
  | "active"
  | "past_due"
  | "incomplete"
  | "incomplete_expired"
  | "unpaid"
  | "canceled";

export interface Capabilities {
  canRead: boolean;
  canWrite: boolean;
  canInvite: boolean;
  bannerType: "none" | "trial" | "past_due" | "read_only" | "canceled";
  bannerMessage: string | null;
  bannerCta: string | null;
}

export function capabilities(
  status: string,
  graceEndsAt?: string | Date | null
): Capabilities {
  switch (status) {
    case "trialing":
      return {
        canRead: true,
        canWrite: true,
        canInvite: true,
        bannerType: "trial",
        bannerMessage: "Your trial is active. Upgrade anytime to maintain access.",
        bannerCta: "Upgrade",
      };

    case "active":
      return {
        canRead: true,
        canWrite: true,
        canInvite: true,
        bannerType: "none",
        bannerMessage: null,
        bannerCta: null,
      };

    case "past_due": {
      return {
        canRead: true,
        canWrite: true,
        canInvite: false, // In past_due, invitations are suspended
        bannerType: "past_due",
        bannerMessage:
          "Your last payment failed. Update your card to keep this workspace active.",
        bannerCta: "Update Card",
      };
    }

    case "incomplete":
      return {
        canRead: true,
        canWrite: true,
        canInvite: false,
        bannerType: "past_due",
        bannerMessage: "Finishing payment verification...",
        bannerCta: "Review",
      };

    case "unpaid":
    case "incomplete_expired":
      return {
        canRead: true,
        canWrite: false, // READ-ONLY MODE
        canInvite: false,
        bannerType: "read_only",
        bannerMessage:
          "This workspace is read-only because payment failed. Nothing has been deleted.",
        bannerCta: "Manage Billing",
      };

    case "canceled":
      return {
        canRead: true,
        canWrite: false, // READ-ONLY MODE
        canInvite: false,
        bannerType: "canceled",
        bannerMessage:
          "Subscription canceled. Your data is retained for 30 days.",
        bannerCta: "Reactivate",
      };

    default:
      return {
        canRead: true,
        canWrite: true,
        canInvite: true,
        bannerType: "none",
        bannerMessage: null,
        bannerCta: null,
      };
  }
}

export function assertWritable(workspace: { subscription_status: string; grace_ends_at?: string | null }): void {
  const caps = capabilities(workspace.subscription_status, workspace.grace_ends_at);
  if (!caps.canWrite) {
    const error = new Error("WORKSPACE_READ_ONLY: This workspace is in read-only mode due to billing status.");
    (error as any).status = 402;
    (error as any).code = "WORKSPACE_READ_ONLY";
    throw error;
  }
}

export function assertCanInvite(workspace: { subscription_status: string; grace_ends_at?: string | null }): void {
  const caps = capabilities(workspace.subscription_status, workspace.grace_ends_at);
  if (!caps.canInvite) {
    const error = new Error("INVITATIONS_SUSPENDED: Invitations are paused while payment is past due.");
    (error as any).status = 402;
    (error as any).code = "INVITATIONS_SUSPENDED";
    throw error;
  }
}
