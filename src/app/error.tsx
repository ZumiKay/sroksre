"use client";

import { useEffect } from "react";
import Image from "next/image";
import ErrorIcon from "../../public/Image/error_icon.png";
import Link from "next/link";
import PrimaryButton from "./component/Button";

export default function RouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[RouteError]", error);
  }, [error]);

  const supportEmail = process.env.NEXT_PUBLIC_ADMIN_EMAIL;

  return (
    <div className="error_container w-full min-h-[75vh] px-4 flex flex-col gap-y-5 justify-center items-center text-center">
      <Image
        src={ErrorIcon}
        alt="Error illustration"
        className="w-[200px] h-[200px] object-contain"
      />
      <h3 className="text-sm font-light">
        Designed by{" "}
        <Link className="text-blue-500 underline" href="https://freepik.com">
          Freepik
        </Link>
      </h3>
      <h1 className="error_title font-bold text-3xl">Something went wrong</h1>
      <p className="error_message font-normal text-lg text-gray-600 max-w-lg">
        <strong>500</strong> — An unexpected error occurred. Please try again.
        {error.digest ? ` (Ref: ${error.digest})` : ""}
      </p>
      <p className="text-base text-gray-600">
        Need help?{" "}
        {supportEmail ? (
          <Link
            className="text-blue-600 underline hover:text-blue-800"
            href={`mailto:${supportEmail}`}
          >
            {supportEmail}
          </Link>
        ) : (
          <Link
            className="text-blue-600 underline hover:text-blue-800"
            href="/contact"
          >
            Contact support
          </Link>
        )}
      </p>

      <div className="flex gap-3 items-center">
        <PrimaryButton
          text="Try Again"
          type="button"
          width="180px"
          onClick={() => reset()}
        />
        <Link
          href="/"
          className="px-5 py-2.5 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-100 font-medium"
        >
          Go Home
        </Link>
      </div>
    </div>
  );
}
