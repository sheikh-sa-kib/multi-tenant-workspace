import Link from "next/link";
import { signUp } from "@/actions/auth";

export default async function SignUpPage(props: {
  searchParams?: Promise<{ error?: string; email?: string }>;
}) {
  const searchParams = await props.searchParams;
  const error = searchParams?.error;
  const initialEmail = searchParams?.email || "";

  return (
    <div className="min-h-screen flex flex-col justify-center items-center px-4 py-12 bg-[#FAFBFC]">
      <div className="w-full max-w-md bg-white border border-[#DFE3E8] p-8 rounded-md shadow-xs">
        <div className="flex items-center space-x-3 mb-8">
          <div className="w-8 h-8 rounded-sm bg-[#2F4858] flex items-center justify-center text-white font-serif-institution font-bold text-sm">
            Q
          </div>
          <span className="font-serif-institution font-bold text-xl tracking-tight text-[#15181B]">
            Quarters
          </span>
        </div>

        <h1 className="font-serif-institution font-semibold text-2xl text-[#15181B] mb-2">
          Create Account
        </h1>
        <p className="text-sm text-[#6E7A85] mb-6">
          Set up your profile to establish your first tenant workspace.
        </p>

        {error && (
          <div className="mb-4 p-3 bg-red-50 border-l-4 border-[#A3261F] text-xs text-[#A3261F]">
            {error}
          </div>
        )}

        <form action={signUp} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#414B54] mb-1">
              Full Name
            </label>
            <input
              type="text"
              name="fullName"
              required
              placeholder="e.g. Jordan Hayes"
              className="w-full px-3 py-2 border border-[#DFE3E8] rounded-sm text-sm focus:outline-none focus:ring-2 focus:ring-[#1B54D6]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#414B54] mb-1">
              Work Email
            </label>
            <input
              type="email"
              name="email"
              required
              defaultValue={initialEmail}
              placeholder="you@company.com"
              className="w-full px-3 py-2 border border-[#DFE3E8] rounded-sm text-sm focus:outline-none focus:ring-2 focus:ring-[#1B54D6]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#414B54] mb-1">
              Password
            </label>
            <input
              type="password"
              name="password"
              required
              placeholder="••••••••••••"
              className="w-full px-3 py-2 border border-[#DFE3E8] rounded-sm text-sm focus:outline-none focus:ring-2 focus:ring-[#1B54D6]"
            />
          </div>

          <button
            type="submit"
            className="w-full py-2.5 px-4 bg-[#15181B] hover:bg-[#2F4858] text-white text-sm font-medium rounded-sm transition-colors cursor-pointer"
          >
            Create Account & Continue
          </button>
        </form>

        <div className="mt-6 pt-4 border-t border-[#DFE3E8] flex justify-between items-center text-xs text-[#6E7A85]">
          <span>Already have an account?</span>
          <Link href="/sign-in" className="text-[#1B54D6] hover:underline font-medium">
            Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}
