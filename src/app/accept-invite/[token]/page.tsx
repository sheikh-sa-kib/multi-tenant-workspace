import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getInvitationByToken, acceptInvitation } from "@/lib/auth/invitation-accept";
import { Seal } from "@/components/workspace/Seal";

interface PageProps {
  params: Promise<{ token: string }>;
}

export default async function AcceptInvitePage({ params }: PageProps) {
  const { token } = await params;
  const { invitation, error } = await getInvitationByToken(token);

  if (error || !invitation) {
    return (
      <div className="min-h-screen bg-[var(--color-floor)] flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-md w-full bg-[var(--color-wall)] p-8 border border-[var(--color-rule)] rounded-[var(--radius-md)] shadow-sm">
          <h1 className="font-serif text-2xl font-semibold text-[var(--color-ink)] mb-3">
            Invitation Not Found
          </h1>
          <p className="text-[var(--color-ink-2)] text-sm mb-6">
            This invitation link is invalid or may have been removed. Please ask an administrator for a new invitation.
          </p>
          <Link
            href="/sign-in"
            className="inline-block px-5 py-2.5 bg-[var(--color-ink)] text-[var(--color-on-dark)] text-sm font-medium rounded-[var(--radius-sm)] hover:opacity-90"
          >
            Go to Sign In
          </Link>
        </div>
      </div>
    );
  }

  // Check Supabase session (using getUser())
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // If already accepted by this user, redirect directly into the workspace
  if (invitation.isAccepted && user && invitation.acceptedBy === user.id) {
    redirect(`/w/${invitation.workspaceSlug}`);
  }

  // Revoked state
  if (invitation.isRevoked) {
    return (
      <div className="min-h-screen bg-[var(--color-floor)] flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-md w-full bg-[var(--color-wall)] p-8 border border-[var(--color-rule)] rounded-[var(--radius-md)] shadow-sm">
          <h1 className="font-serif text-2xl font-semibold text-[var(--color-ink)] mb-3">
            Invitation Cancelled
          </h1>
          <p className="text-[var(--color-ink-2)] text-sm mb-6">
            This invitation to join {invitation.workspaceName} was cancelled by an administrator.
          </p>
          <Link
            href="/sign-in"
            className="inline-block px-5 py-2.5 bg-[var(--color-ink)] text-[var(--color-on-dark)] text-sm font-medium rounded-[var(--radius-sm)] hover:opacity-90"
          >
            Return to Quarters
          </Link>
        </div>
      </div>
    );
  }

  // Expired state
  if (invitation.isExpired) {
    const formattedDate = new Date(invitation.expiresAt).toLocaleDateString("en-US", {
      day: "numeric",
      month: "long",
    });
    return (
      <div className="min-h-screen bg-[var(--color-floor)] flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-md w-full bg-[var(--color-wall)] p-8 border border-[var(--color-rule)] rounded-[var(--radius-md)] shadow-sm">
          <h1 className="font-serif text-2xl font-semibold text-[var(--color-ink)] mb-3">
            Invitation Expired
          </h1>
          <p className="text-[var(--color-ink-2)] text-sm mb-6">
            This invitation expired on {formattedDate}. Ask {invitation.invitedByName} for a new one.
          </p>
          <Link
            href="/sign-in"
            className="inline-block px-5 py-2.5 bg-[var(--color-ink)] text-[var(--color-on-dark)] text-sm font-medium rounded-[var(--radius-sm)] hover:opacity-90"
          >
            Return to Quarters
          </Link>
        </div>
      </div>
    );
  }

  // Already accepted by someone else
  if (invitation.isAccepted) {
    return (
      <div className="min-h-screen bg-[var(--color-floor)] flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-md w-full bg-[var(--color-wall)] p-8 border border-[var(--color-rule)] rounded-[var(--radius-md)] shadow-sm">
          <h1 className="font-serif text-2xl font-semibold text-[var(--color-ink)] mb-3">
            Already Accepted
          </h1>
          <p className="text-[var(--color-ink-2)] text-sm mb-6">
            This invitation has already been claimed.
          </p>
          <Link
            href="/sign-in"
            className="inline-block px-5 py-2.5 bg-[var(--color-ink)] text-[var(--color-on-dark)] text-sm font-medium rounded-[var(--radius-sm)] hover:opacity-90"
          >
            Go to Sign In
          </Link>
        </div>
      </div>
    );
  }

  // Action for accepting the invitation
  async function handleAcceptAction() {
    "use server";
    const client = await createClient();
    const {
      data: { user: currentUser },
    } = await client.auth.getUser();

    if (!currentUser) {
      redirect(`/sign-in?returnTo=/accept-invite/${token}`);
    }

    const result = await acceptInvitation(token, {
      id: currentUser.id,
      email: currentUser.email,
    });

    if (!result.success) {
      redirect(`/accept-invite/${token}?error=${encodeURIComponent(result.error || "Failed to accept")}`);
    }

    redirect(`/w/${result.slug}`);
  }

  const isDifferentEmail =
    user && user.email?.toLowerCase() !== invitation.email.toLowerCase();

  return (
    <div className="min-h-screen bg-[var(--color-floor)] flex flex-col items-center justify-center p-6">
      <div className="max-w-md w-full bg-[var(--color-wall)] border border-[var(--color-rule)] rounded-[var(--radius-md)] p-8 shadow-sm text-center">
        <div className="flex justify-center mb-6">
          <Seal
            workspace={{
              id: invitation.workspaceId,
              name: invitation.workspaceName,
              seal_hue: invitation.workspaceSealHue,
            }}
            size="lg"
          />
        </div>

        <h1 className="font-serif text-2xl font-semibold text-[var(--color-ink)] mb-2">
          Join {invitation.workspaceName}
        </h1>
        <p className="text-sm text-[var(--color-ink-2)] mb-6">
          <strong>{invitation.invitedByName}</strong> invited you to collaborate as a{" "}
          <span className="font-medium text-[var(--color-ink)] capitalize">
            {invitation.role}
          </span>
          .
        </p>

        {!user ? (
          <div className="space-y-3">
            <p className="text-xs text-[var(--color-ink-3)] mb-4">
              Sign in or create an account to accept this invitation.
            </p>
            <Link
              href={`/sign-in?returnTo=/accept-invite/${token}`}
              className="block w-full py-2.5 px-4 bg-[var(--color-ink)] text-[var(--color-on-dark)] text-sm font-medium rounded-[var(--radius-sm)] hover:opacity-90 text-center"
            >
              Sign In to Accept
            </Link>
            <Link
              href={`/sign-up?returnTo=/accept-invite/${token}&email=${encodeURIComponent(invitation.email)}`}
              className="block w-full py-2.5 px-4 bg-[var(--color-floor-2)] text-[var(--color-ink)] border border-[var(--color-rule)] text-sm font-medium rounded-[var(--radius-sm)] hover:bg-[var(--color-rule)] text-center"
            >
              Create an Account
            </Link>
          </div>
        ) : (
          <div>
            {isDifferentEmail && (
              <div className="mb-6 p-4 text-left bg-[var(--color-floor-2)] border border-[var(--color-rule)] rounded-[var(--radius-sm)] text-xs text-[var(--color-ink-2)] space-y-1">
                <p className="font-medium text-[var(--color-ink)]">Account Mismatch Notice</p>
                <p>
                  This invitation was sent to <strong className="text-[var(--color-ink)]">{invitation.email}</strong>.
                </p>
                <p>
                  You are currently signed in as <strong className="text-[var(--color-ink)]">{user.email}</strong>.
                </p>
                <p className="pt-1 text-[var(--color-ink-3)]">
                  You may accept as your current account, or switch accounts below.
                </p>
              </div>
            )}

            <form action={handleAcceptAction} className="space-y-3">
              <button
                type="submit"
                className="w-full py-2.5 px-4 bg-[var(--color-ink)] text-[var(--color-on-dark)] text-sm font-medium rounded-[var(--radius-sm)] hover:opacity-90 cursor-pointer"
              >
                {isDifferentEmail
                  ? `Accept as ${user.email}`
                  : `Accept Invitation`}
              </button>

              {isDifferentEmail && (
                <Link
                  href={`/sign-in?returnTo=/accept-invite/${token}`}
                  className="block w-full py-2 text-xs text-[var(--color-ink-3)] hover:text-[var(--color-ink)] text-center"
                >
                  Sign in as {invitation.email} instead
                </Link>
              )}
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
