"use client";

import { ChangeEvent, memo, useCallback, useEffect, useState } from "react";
import React from "react";
import Image from "next/image";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCheck,
  faChevronDown,
  faCircleInfo,
  faFilter,
  faMagnifyingGlass,
  faPlus,
} from "@fortawesome/free-solid-svg-icons";
import { Spinner } from "@heroui/react";
import { ApiRequest } from "@/src/context/CustomHook";
import {
  BannersType,
  Containertype,
} from "../../../severactions/containeraction";
import { SelectType } from "@/src/types/productAction.type";
import { SelectField } from "../../SelectField";

const PAGE_SIZE = 12;

interface Filter {
  q: string;
  limit: number;
  parentcate?: string;
  subcate?: string;
}

const INITIAL_FILTER: Filter = { q: "", limit: PAGE_SIZE };

const GRID_CLASS =
  "w-full grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4";

export const AddBannerContainer = memo(function AddBannerContainer({
  setdata,
  data,
  singleselect,
}: {
  data: Containertype;
  setdata: React.Dispatch<React.SetStateAction<Containertype>>;
  singleselect?: boolean;
}) {
  const [loading, setloading] = useState(false);
  const [islimit, setlimit] = useState(true);
  const [banners, setbanners] = useState<BannersType[]>([]);
  const [showFilters, setShowFilters] = useState(false);
  const [cate, setcate] = useState<{
    parent: Array<SelectType>;
    sub?: Array<SelectType>;
  }>({ parent: [] });
  const [filter, setfilter] = useState<Filter>(INITIAL_FILTER);

  const isProduct = data.type === "scrollable";
  const itemType = isProduct ? "products" : "banners";
  const hasFilters = !!(filter.q || filter.parentcate || filter.subcate);
  const selectedCount = data.items.length;

  // ---------- data ----------

  useEffect(() => {
    let isMounted = true;

    const fetchdata = async () => {
      setloading(true);
      try {
        const url = !isProduct
          ? `/api/home/banner?take=${filter.limit}${
              filter.q ? `&q=${filter.q}` : ""
            }&ty=${data.type}`
          : `/api/home/product?limit=${filter.limit}${
              filter.q ? `&q=${filter.q}` : ""
            }${filter.parentcate ? `&pid=${filter.parentcate}` : ""}${
              filter.subcate ? `&cid=${filter.subcate}` : ""
            }${data.id ? `&conId=${data.id}` : ""}`;

        const request = await ApiRequest(url, undefined, "GET");

        if (request.success && isMounted) {
          setbanners(request.data);
          setlimit(request.isLimit ?? false);
        }
      } catch (error) {
        console.log("Failed to fetch data:", error);
      } finally {
        if (isMounted) setloading(false);
      }
    };

    const timeoutId = setTimeout(fetchdata, filter.q ? 300 : 0);

    return () => {
      isMounted = false;
      clearTimeout(timeoutId);
    };
  }, [
    filter.q,
    filter.parentcate,
    filter.subcate,
    filter.limit,
    data.type,
    data.id,
    isProduct,
  ]);

  // Category options load the first time the filters open
  useEffect(() => {
    if (!showFilters || cate.parent.length > 0) return;
    let isMounted = true;
    ApiRequest("/api/categories/select?ty=parent", undefined, "GET")
      .then((res) => {
        if (res.success && isMounted) {
          setcate((prev) => ({ ...prev, parent: res.data }));
        }
      })
      .catch((error) => console.log("Failed to fetch categories:", error));
    return () => {
      isMounted = false;
    };
  }, [showFilters, cate.parent.length]);

  // ---------- handlers ----------

  const handleToggle = useCallback(
    (banner: BannersType) => {
      setdata((prev) => {
        const isSelected = prev.items.some((i) => i.item?.id === banner.id);
        if (isSelected) {
          return {
            ...prev,
            items: prev.items.filter((i) => i.item?.id !== banner.id),
          };
        }
        const item = {
          item: {
            id: banner.id,
            name: banner.name,
            type: banner.type,
            image: banner.image,
          },
        };
        return {
          ...prev,
          items: singleselect ? [item] : [...prev.items, item],
        };
      });
    },
    [singleselect, setdata],
  );

  const handleParentChange = useCallback(async (value: string) => {
    setfilter((prev) => ({
      ...prev,
      limit: PAGE_SIZE,
      parentcate: value || undefined,
      subcate: undefined,
    }));
    setcate((prev) => ({ ...prev, sub: undefined }));
    if (!value) return;
    try {
      const res = await ApiRequest(
        `/api/categories/select?ty=child&pid=${value}`,
        undefined,
        "GET",
      );
      if (res.success) setcate((prev) => ({ ...prev, sub: res.data }));
    } catch (error) {
      console.log("Failed to fetch subcategories:", error);
    }
  }, []);

  const handleSubChange = useCallback((value: string) => {
    setfilter((prev) => ({
      ...prev,
      limit: PAGE_SIZE,
      subcate: value || undefined,
    }));
  }, []);

  const handleSearchChange = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    setfilter((prev) => ({ ...prev, q: e.target.value, limit: PAGE_SIZE }));
  }, []);

  const clearFilters = useCallback(() => {
    setfilter(INITIAL_FILTER);
    setcate((prev) => ({ ...prev, sub: undefined }));
  }, []);

  const clearSelection = useCallback(() => {
    setdata((prev) => ({ ...prev, items: [] }));
  }, [setdata]);

  const handleLoadMore = useCallback(() => {
    setfilter((prev) => ({ ...prev, limit: prev.limit + PAGE_SIZE }));
  }, []);

  // ---------- render ----------

  // Skeletons only on the first load; later loads keep the current grid
  const isFirstLoad = loading && banners.length === 0;

  return (
    <div className="addbannerContainer w-full flex flex-col gap-4 pb-4">
      {/* Toolbar: stays visible while the list scrolls */}
      <div className="sticky top-0 z-10 -mx-4 px-4 pt-1 pb-3 bg-gray-800/95 backdrop-blur-sm border-b border-gray-700 flex flex-col gap-3">
        <div className="flex flex-row flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-48">
            <FontAwesomeIcon
              icon={faMagnifyingGlass}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 pointer-events-none"
            />
            <input
              type="search"
              value={filter.q}
              onChange={handleSearchChange}
              placeholder={`Search ${itemType} by name`}
              aria-label={`Search ${itemType}`}
              className="w-full h-10 pl-9 pr-3 rounded-lg bg-gray-900/60 border border-gray-600 text-sm text-white placeholder:text-gray-400 outline-none transition-colors focus:border-blue-400 focus:ring-2 focus:ring-blue-400/30"
            />
          </div>

          {isProduct && (
            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              aria-expanded={showFilters}
              className={`h-10 px-3 rounded-lg border text-sm font-medium flex items-center gap-2 transition-colors ${
                showFilters || filter.parentcate
                  ? "bg-blue-500/15 border-blue-400 text-blue-200"
                  : "bg-gray-900/60 border-gray-600 text-gray-200 hover:border-gray-400"
              }`}
            >
              <FontAwesomeIcon icon={faFilter} className="text-xs" />
              Category
              <FontAwesomeIcon
                icon={faChevronDown}
                className={`text-[10px] transition-transform ${showFilters ? "rotate-180" : ""}`}
              />
            </button>
          )}

          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="h-10 px-3 rounded-lg text-sm font-medium text-gray-300 hover:text-white hover:bg-gray-700 transition-colors"
            >
              Clear filters
            </button>
          )}

          <div className="ml-auto flex items-center gap-2">
            <span
              className={`h-8 px-3 rounded-full text-xs font-semibold flex items-center gap-1.5 ${
                selectedCount > 0
                  ? "bg-blue-500 text-white"
                  : "bg-gray-700 text-gray-300"
              }`}
            >
              {selectedCount > 0 && (
                <FontAwesomeIcon icon={faCheck} className="text-[10px]" />
              )}
              {singleselect && selectedCount === 0
                ? "Pick one"
                : `${selectedCount} selected`}
            </span>
            {selectedCount > 0 && (
              <button
                type="button"
                onClick={clearSelection}
                className="h-8 px-2.5 rounded-full text-xs font-semibold text-red-300 hover:text-white hover:bg-red-500/80 transition-colors"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {isProduct && showFilters && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SelectField
              ariaLabel="Parent category"
              placeholder="Any category"
              size="md"
              allowNone
              noneLabel="Any category"
              value={filter.parentcate ?? ""}
              options={cate.parent}
              isLoading={cate.parent.length === 0}
              onChange={handleParentChange}
            />
            <SelectField
              ariaLabel="Sub category"
              placeholder={
                filter.parentcate
                  ? "Any sub category"
                  : "Choose a category first"
              }
              size="md"
              allowNone
              noneLabel="Any sub category"
              value={filter.subcate ?? ""}
              options={cate.sub ?? []}
              isDisabled={!filter.parentcate}
              onChange={handleSubChange}
            />
          </div>
        )}

        {(data.type === "slide" ||
          data.type === "banner" ||
          data.type === "category") && (
          <p className="text-xs text-gray-400 flex items-center gap-1.5">
            <FontAwesomeIcon icon={faCircleInfo} className="text-gray-500" />
            {data.type === "category" ? (
              <span>
                Only banners that link to a{" "}
                <strong className="text-gray-200">category</strong> are listed.
                Small and Normal sizes both fit.
              </span>
            ) : (
              <span>
                {data.type === "slide" ? "Slideshows" : "Banner sections"} are
                16:9, so only <strong className="text-gray-200">Normal</strong>{" "}
                size banners are listed.
              </span>
            )}
          </p>
        )}
      </div>

      {/* Results */}
      {isFirstLoad ? (
        <div className={GRID_CLASS} aria-busy>
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="flex flex-col gap-2 animate-pulse">
              <div
                className={`w-full rounded-xl bg-gray-700/70 ${
                  isProduct ? "aspect-square" : "aspect-video"
                }`}
              />
              <div className="h-3 w-2/3 rounded-sm bg-gray-700/70" />
            </div>
          ))}
        </div>
      ) : banners.length > 0 ? (
        <div className={GRID_CLASS}>
          {banners.map((banner) => (
            <PickerTile
              key={banner.id}
              banner={banner}
              isProduct={isProduct}
              order={data.items.findIndex((i) => i.item?.id === banner.id) + 1}
              showOrder={!singleselect}
              onToggle={handleToggle}
            />
          ))}
        </div>
      ) : (
        <div className="w-full py-14 flex flex-col items-center justify-center gap-3 text-center rounded-xl border border-dashed border-gray-600">
          <span className="w-12 h-12 rounded-full bg-gray-700 text-gray-400 flex items-center justify-center">
            <FontAwesomeIcon icon={faMagnifyingGlass} />
          </span>
          <p className="text-sm font-semibold text-gray-200">
            No {itemType} found
          </p>
          <p className="text-xs text-gray-400 max-w-xs">
            {hasFilters
              ? "Try a different search or clear the filters."
              : `There are no ${itemType} to add yet.`}
          </p>
          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="mt-1 h-9 px-4 rounded-lg text-sm font-semibold bg-gray-700 text-white hover:bg-gray-600 transition-colors"
            >
              Clear filters
            </button>
          )}
        </div>
      )}

      {!islimit && banners.length > 0 && (
        <button
          type="button"
          onClick={handleLoadMore}
          disabled={loading}
          className="w-full h-10 rounded-lg border border-gray-600 text-sm font-semibold text-gray-200 hover:bg-gray-700 hover:border-gray-500 disabled:opacity-60 transition-colors flex items-center justify-center gap-2"
        >
          {loading && <Spinner size="sm" color="white" />}
          {loading ? "Loading..." : `Show more ${itemType}`}
        </button>
      )}
    </div>
  );
});

/** One selectable banner or product in the picker grid */
const PickerTile = memo(function PickerTile({
  banner,
  isProduct,
  order,
  showOrder,
  onToggle,
}: {
  banner: BannersType;
  isProduct: boolean;
  /** 1-based position in the selection, 0 when not selected */
  order: number;
  showOrder: boolean;
  onToggle: (banner: BannersType) => void;
}) {
  const selected = order > 0;
  const aspect = isProduct
    ? "aspect-square"
    : banner.type === "small"
      ? "aspect-4/3"
      : "aspect-video";

  return (
    <button
      type="button"
      onClick={() => onToggle(banner)}
      aria-pressed={selected}
      aria-label={`${selected ? "Remove" : "Add"} ${banner.name || "item"}`}
      className="group w-full flex flex-col gap-2 text-left outline-none"
    >
      <div
        className={`relative w-full ${aspect} rounded-xl overflow-hidden transition-shadow duration-200 ${
          isProduct ? "bg-white" : "bg-gray-900"
        } ${
          selected
            ? "ring-2 ring-blue-400 ring-offset-2 ring-offset-gray-800"
            : "ring-1 ring-gray-700 group-hover:ring-gray-400 group-focus-visible:ring-2 group-focus-visible:ring-blue-400"
        }`}
      >
        {banner.image?.url && (
          <Image
            src={banner.image.url}
            alt=""
            fill
            sizes="(min-width: 1024px) 240px, (min-width: 640px) 33vw, 50vw"
            className={`transition-transform duration-300 group-hover:scale-[1.03] ${
              isProduct ? "object-contain p-2" : "object-cover"
            }`}
          />
        )}

        <div
          className={`absolute inset-0 transition-colors ${
            selected
              ? "bg-blue-500/15"
              : "bg-transparent group-hover:bg-black/10"
          }`}
        />

        {/* Selection order (multi) or check (single); "+" on hover */}
        <span
          className={`absolute top-2 right-2 w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shadow-md transition-all ${
            selected
              ? "bg-blue-500 text-white"
              : "bg-black/50 text-white border border-white/60 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
          }`}
        >
          {selected && showOrder ? (
            order
          ) : (
            <FontAwesomeIcon icon={selected ? faCheck : faPlus} />
          )}
        </span>
      </div>
      <p
        className={`text-xs sm:text-sm font-medium line-clamp-1 transition-colors ${
          selected ? "text-blue-200" : "text-gray-200 group-hover:text-white"
        }`}
      >
        {banner.name || "Untitled"}
      </p>
    </button>
  );
});
