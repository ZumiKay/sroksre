"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import PaginationCustom from "@/src/app/component/Pagination_Component";
import { errorToast } from "@/src/app/component/Loading";
import useCheckSession from "@/src/hooks/useCheckSession";

interface PaginationSSRProps {
  total: number;
  pages?: number;
  limit?: string;
  /** Verify the user's session before changing page size (dashboard only) */
  requireSession?: boolean;
  loadingText?: string;
}

export const PaginationSSR = ({
  total,
  pages,
  limit,
  requireSession = true,
  loadingText = "Loading orders...",
}: PaginationSSRProps) => {
  const [page, setpage] = useState(pages ?? 1);
  const [show, setshow] = useState(limit ?? "1");
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();
  const { handleCheckSession } = useCheckSession();

  // The server sent a new page: follow it and stop the spinner
  const [synced, setSynced] = useState({ pages, limit });
  if (synced.pages !== pages || synced.limit !== limit) {
    setSynced({ pages, limit });
    setpage(pages ?? 1);
    setshow(limit ?? "1");
    setIsLoading(false);
  }

  const handleSelectPage = async (value: number | string) => {
    setIsLoading(true);
    if (requireSession) {
      const isValid = await handleCheckSession();
      if (!isValid) {
        errorToast("Can't Verify Session", {
          toastId: "OrderManagementPagination",
        });
        setIsLoading(false);
        return;
      }
    }

    const searchparam = new URLSearchParams(searchParams);
    searchparam.set("p", "1");
    searchparam.set("show", `${value}`);
    setpage(1);
    router.push(`?${searchparam}`, { scroll: false });
  };

  const handlePageChange = () => {
    setIsLoading(true);
  };

  return (
    <div className="w-full h-fit relative">
      {isLoading && (
        <div className="absolute inset-0 bg-white/80 backdrop-blur-sm z-10 flex items-center justify-center rounded-lg min-h-24">
          <div className="flex flex-col items-center gap-3">
            <div className="animate-spin rounded-full h-10 w-10 border-b-3 border-blue-600" />
            <p className="text-sm text-gray-700 font-medium">
              {loadingText}
            </p>
          </div>
        </div>
      )}
      <PaginationCustom
        page={page}
        show={show}
        setpage={setpage}
        setshow={setshow}
        count={total}
        onSelectShowPerPage={handleSelectPage}
        onPageChange={handlePageChange}
      />
    </div>
  );
};
