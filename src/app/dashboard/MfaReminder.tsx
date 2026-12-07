"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faShieldHalved,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";

const DISMISS_KEY = "mfa-reminder-dismissed";

/**
 * Banner asking an admin without two-factor login to set it up.
 * - "required" (ADMIN_MFA_REQUIRED=true): admin features stay locked until
 *   it's done, so the banner can't be dismissed.
 * - "recommended": can be hidden for the rest of the browser session.
 */
export default function MfaReminder({
  mode,
}: {
  mode: "required" | "recommended";
}) {
  const pathname = usePathname();
  // Read after hydration (server snapshot is "not dismissed") so the server
  // and first client render match.
  const dismissedEarlier = useSyncExternalStore(
    () => () => {},
    () => sessionStorage.getItem(DISMISS_KEY) === "1",
    () => false,
  );
  const [dismissedNow, setDismissedNow] = useState(false);
  const dismissed =
    mode === "recommended" && (dismissedEarlier || dismissedNow);

  // The security page is where they set it up; no need to point there.
  if (dismissed || pathname?.startsWith("/dashboard/security")) return null;

  const required = mode === "required";

  return (
    <div className="w-full px-4 pt-4 sm:px-6 lg:px-8">
      <div
        role="status"
        className={`max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center gap-3 rounded-2xl border px-4 py-3 text-sm ${
          required
            ? "bg-amber-50 border-amber-200 text-amber-900"
            : "bg-indigo-50 border-indigo-200 text-indigo-900"
        }`}
      >
        <FontAwesomeIcon icon={faShieldHalved} className="hidden sm:block" />
        <p className="flex-1">
          <span className="font-semibold">Set up two-factor login.</span>{" "}
          {required
            ? "Products, inventory, user management and live order notifications stay locked until you do."
            : "It protects the store if your password is ever stolen."}
        </p>
        <div className="flex items-center gap-2">
          <Link
            href="/dashboard/security"
            className={`rounded-xl px-3 py-1.5 font-medium text-white transition-colors ${
              required
                ? "bg-amber-600 hover:bg-amber-700"
                : "bg-indigo-600 hover:bg-indigo-700"
            }`}
          >
            Set up now
          </Link>
          {!required && (
            <button
              type="button"
              aria-label="Dismiss reminder"
              className="rounded-lg p-1.5 hover:bg-indigo-100"
              onClick={() => {
                sessionStorage.setItem(DISMISS_KEY, "1");
                setDismissedNow(true);
              }}
            >
              <FontAwesomeIcon icon={faXmark} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
