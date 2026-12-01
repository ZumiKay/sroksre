"use client";
import Image from "next/image";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faPlus,
  faEllipsisVertical,
  faWandMagicSparkles,
  faTrash,
  faBox,
  faFolder,
  faImage,
  faTags,
  faPenToSquare,
  faBoxesStacked,
  faTrashCan,
  faCircle,
  faArrowRight,
  faClock,
  faFire,
  faLayerGroup,
} from "@fortawesome/free-solid-svg-icons";
import { IconDefinition } from "@fortawesome/fontawesome-svg-core";
import Logo from "../../../public/Image/Logo.svg";
import Menu from "../../../public/Image/Menu.svg";
import Search from "../../../public/Image/Search.svg";
import Cart from "../../../public/Image/cart.svg";
import Profile from "../../../public/Image/profile.svg";
import DefaultImage from "../../../public/Image/default.png";
import ActiveBell from "../../../public/Image/blackbell.svg";
import Bell from "../../../public/Image/whitebell.svg";
import {
  CSSProperties,
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  useEffectEvent,
} from "react";
import { useRouter } from "next/navigation";
import { AccountMenu, CartMenu } from "./SideMenu";
import Link from "next/link";
import {
  BannerInitialize,
  CateogoryState,
  Productinitailizestate,
  PromotionInitialize,
  useGlobalStore,
} from "@/src/context/GlobalContext";
import {
  ApiRequest,
  isTouchOrPhoneWidth,
  useScreenSize,
} from "@/src/context/CustomHook";
import { errorToast, infoToast } from "./Loading";
import { useDataRefresh } from "@/src/hooks/useDataRefresh";
import { CheckedNotification } from "../severactions/notification_action";
import { Box, CircularProgress } from "@mui/material";
import CookieConsent from "react-cookie-consent";
import Homecontainermodal from "./HomePage/Modals";
import { AnimatePresence } from "framer-motion";
import SearchContainer from "./Modals/Search";
import { CloseVector } from "./Asset";
import {
  Button,
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger,
  Modal,
  ModalBody,
  ModalContent,
  ModalHeader,
} from "@heroui/react";
import { useSocket } from "@/src/context/SocketContext";
import React from "react";
import { NotificationType, Usersessiontype } from "@/src/types/user.type";

// Phones get the same 40px tap target for every icon; desktop is unchanged
const NAV_ICON_BUTTON =
  "shrink-0 max-md:w-10 max-md:h-10 max-md:grid max-md:place-items-center max-md:rounded-full max-md:active:bg-black/5";

export default function Navbar({
  session,
  initialCartCount = 0,
  initialNotificationCount = 0,
  loading = false,
}: {
  initialCartCount?: number;
  initialNotificationCount?: number;
  session: Usersessiontype | null;
  loading?: boolean;
}) {
  const cart = useGlobalStore((s) => s.cart);
  const setcart = useGlobalStore((s) => s.setcart);
  const carttotal = useGlobalStore((s) => s.carttotal);
  const setcarttotal = useGlobalStore((s) => s.setcarttotal);
  const setopenmodal = useGlobalStore((s) => s.setopenmodal);
  const openmodal = useGlobalStore((s) => s.openmodal);
  const [categories, setcategories] = useState(false);
  const [profile, setprofile] = useState(false);
  const [opennotification, setnotification] = useState(false);
  const [checkNotification, setchecknotify] = useState<number | undefined>(
    initialNotificationCount,
  );

  const { isMobile, isTablet } = useScreenSize();
  const isPhoneWidth = isMobile || isTablet;
  const socket = useSocket();

  const router = useRouter();
  const navref = useRef<HTMLElement | HTMLImageElement>(null);
  const notiref = useRef<HTMLDivElement>(null);
  const isCustomer = !!session && session.role !== "ADMIN";
  // Set when "Notifications" is picked in the account menu on a phone
  const pendingNotification = useRef(false);

  // Mobile: collapse to a logo-only bar on scroll down; first tap expands it.
  const [compact, setcompact] = useState(false);
  const scrollAnchor = useRef(0);
  const overlayOpen =
    categories ||
    profile ||
    cart ||
    opennotification ||
    !!openmodal?.searchcon ||
    !!openmodal?.homecontainer;
  const isCompact = isPhoneWidth && compact && !overlayOpen;

  useEffect(() => {
    if (!isPhoneWidth) return;
    scrollAnchor.current = window.scrollY;
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        const y = window.scrollY;
        if (y <= 8) {
          // Back at the top: show the full bar again
          scrollAnchor.current = 0;
          setcompact(false);
        } else if (y - scrollAnchor.current > 40) {
          scrollAnchor.current = y;
          setcompact(true);
        } else if (y < scrollAnchor.current) {
          // Scrolling up: measure the next downward scroll from here
          scrollAnchor.current = y;
        }
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [isPhoneWidth]);

  useEffect(() => {
    document.documentElement.style.setProperty(
      "--navbar-height",
      isCompact ? "40px" : "60px",
    );
  }, [isCompact]);

  // While compact, the first tap only expands the bar; it doesn't reach the
  // logo or anything else underneath.
  const handleCompactTap = (e: React.MouseEvent) => {
    if (!isCompact) return;
    e.preventDefault();
    e.stopPropagation();
    scrollAnchor.current = window.scrollY;
    setcompact(false);
  };

  // Initialize cart total from server-side data
  useEffect(() => {
    if (initialCartCount && !carttotal) {
      setcarttotal(initialCartCount);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCartCount]);

  // Use optimized data refresh hook for cart
  const { refresh: refreshCart } = useDataRefresh<number>({
    onRefresh: (data) => setcarttotal(data),
    enabled: !!session && session.role !== "ADMIN",
    endpoint: "/api/order/cart?count=1",
  });

  // The initial count arrives after the first render; keep the dot in sync.
  const [syncedInitialCount, setSyncedInitialCount] = useState(
    initialNotificationCount,
  );
  if (syncedInitialCount !== initialNotificationCount) {
    setSyncedInitialCount(initialNotificationCount);
    setchecknotify(initialNotificationCount);
  }

  // Poll for unread notifications every 30 seconds (admins and customers)
  useDataRefresh({
    onRefresh: (data: { id: number; checked: boolean }[]) =>
      setchecknotify(data?.length ?? 0),
    enabled: !!session,
    endpoint: "/api/users/notification?ty=check",
    interval: 30000,
  });

  // Expose getCartTotal for external components via context
  useEffect(() => {
    if (session && session.role !== "ADMIN") {
      // Store refresh function in global context if needed
      (window as unknown as { [x: string]: unknown }).__refreshCart =
        refreshCart;
    }
  }, [session, refreshCart]);

  useEffect(() => {
    if (session?.role === "ADMIN") {
      if (!socket) return;

      const handleNotification = () => {
        infoToast("New Notification");
        setchecknotify((prev) => (prev ?? 0) + 1);
      };

      socket.on("receiveNotification", handleNotification);
      return () => {
        socket.off("receiveNotification", handleNotification);
      };
    }
  }, [socket, session]);

  useEffect(() => {
    const handleEventClick = (e: globalThis.MouseEvent) => {
      if (
        notiref.current &&
        !notiref.current.contains(e.target as Node) &&
        navref.current &&
        !navref.current.contains(e.target as Node)
      ) {
        setnotification(false);
      }
    };
    window.addEventListener("click", handleEventClick, { passive: false });

    return () => {
      window.removeEventListener("click", handleEventClick);
    };
  }, []);

  return (
    <>
      <nav
        onClickCapture={handleCompactTap}
        aria-label={isCompact ? "Tap to show the full menu" : undefined}
        className={`navbar__container sticky top-0 z-50 w-full bg-[#F3F3F3] flex flex-row items-center transition-[height] duration-200 ease-out ${
          isCompact
            ? "h-10 justify-center cursor-pointer"
            : "h-15 justify-between"
        }`}
      >
        {categories && <CategoriesContainer setopen={setcategories} />}

        <div
          className={`first_section w-1/2 h-full flex items-center pl-3 max-md:w-auto max-md:flex-1 max-md:basis-0 max-md:pl-1 max-md:gap-x-1 ${isCompact ? "hidden" : ""}`}
        >
          <button
            type="button"
            aria-label="Categories"
            aria-expanded={categories}
            onClick={() => setcategories(!categories)}
            className={NAV_ICON_BUTTON}
          >
            <Image
              className="menu_icon w-7.5 h-7.5 max-md:w-6 max-md:h-6 object-fill transition rounded-md"
              src={Menu}
              alt=""
              width={100}
              height={100}
              priority={true}
              style={categories ? { backgroundColor: "lightgray" } : {}}
            />
          </button>

          <button
            type="button"
            aria-label="Search"
            onClick={() =>
              setopenmodal((prev) => ({ ...prev, searchcon: true }))
            }
            className={`hidden max-md:grid ${NAV_ICON_BUTTON}`}
          >
            <Image
              src={Search}
              alt=""
              className="search w-7 h-7 object-contain"
              width={50}
              height={50}
              quality={50}
            />
          </button>
        </div>
        <div
          className={`second_section w-full h-fit relative flex justify-center transition-[top] duration-200 max-md:w-auto max-md:shrink-0 ${isCompact ? "top-0" : "top-2 max-md:top-0"}`}
        >
          <Image
            src={Logo}
            alt="logo"
            className={`Logo object-contain grayscale transition-all duration-200 ${
              isCompact ? "w-14 h-7" : "w-25 h-12.5 max-md:w-20 max-md:h-10"
            }`}
            priority={true}
            onClick={() => router.push("/")}
          />
        </div>
        <div
          className={`third_section w-1/2 h-full flex flex-row gap-x-10 items-center justify-end pr-5 max-md:w-auto max-md:flex-1 max-md:basis-0 max-md:gap-x-1 max-md:pr-1 ${isCompact ? "hidden" : ""}`}
        >
          <Image
            src={Search}
            alt="search"
            className="search w-12.5 h-12.5 object-contain transition hover:-translate-y-2 max-md:hidden"
            width={50}
            height={50}
            quality={50}
            onClick={() =>
              setopenmodal((prev) => ({ ...prev, searchcon: true }))
            }
          />

          {session && session.role !== "ADMIN" && (
            <button
              type="button"
              aria-label={`Cart, ${carttotal ?? 0} items`}
              onMouseEnter={() => setcart(true)}
              onClick={() => setcart(true)}
              className={`cart_container relative ${NAV_ICON_BUTTON}`}
            >
              <Image
                src={Cart}
                alt=""
                className="cart min-w-7.5 min-h-7.5 max-w-7.5 max-h-7.5 w-full h-full object-contain transition md:hover:-translate-y-2 max-md:min-w-6 max-md:min-h-6 max-md:max-w-6 max-md:max-h-6"
                width={50}
                height={50}
              />
              <span className="text-[13px] w-5 h-5 grid place-content-center absolute -bottom-6 top-0 -right-3 bg-gray-500 text-white rounded-[50%] max-md:bottom-auto max-md:top-0.5 max-md:right-0 max-md:w-4.5 max-md:h-4.5 max-md:text-[11px]">
                {loading ? (
                  <span className="inline-block w-2 h-2 bg-white rounded-full animate-pulse"></span>
                ) : (
                  (carttotal ?? 0)
                )}
              </span>
            </button>
          )}

          {session && (
            // Customers on phones reach notifications from the account menu
            <div
              className={`w-7.5 h-7.5 relative max-md:w-10 max-md:h-10 max-md:grid max-md:place-items-center ${
                isCustomer ? "max-md:hidden" : ""
              }`}
            >
              <Image
                ref={navref as never}
                src={!opennotification ? Bell : ActiveBell}
                alt="notification"
                onClick={() => setnotification(!opennotification)}
                width={30}
                height={30}
                className="bell min-w-7.5 min-h-7.5 max-md:min-w-6 max-md:min-h-6 max-md:w-6 max-md:h-6 object-fill transition-all active:bg-gray-200 active:shadow-xl rounded-xl"
              />

              {loading ? (
                <span className="absolute top-0 -right-1 w-2.5 h-2.5 rounded-full bg-gray-400 animate-pulse max-md:top-1.5 max-md:right-1.5"></span>
              ) : (
                !!checkNotification && (
                  <span className="absolute top-0 -right-1 w-2.5 h-2.5 rounded-2xl bg-red-500 max-md:top-1.5 max-md:right-1.5"></span>
                )
              )}
            </div>
          )}

          <button
            type="button"
            aria-label={
              !session
                ? "Sign in"
                : checkNotification
                  ? "Account, unread notifications"
                  : "Account"
            }
            onMouseEnter={() => session && setprofile(true)}
            onClick={() =>
              !session
                ? router.push("/account", { scroll: false })
                : setprofile(true)
            }
            className={`relative ${NAV_ICON_BUTTON}`}
          >
            <Image
              src={Profile}
              alt=""
              className="cart w-10 h-10 max-md:w-7 max-md:h-7 object-contain transition md:hover:-translate-y-2"
            />
            {session && !loading && !!checkNotification && isMobile && (
              <span className="absolute top-0.5 right-0.5 max-md:top-1.5 max-md:right-1.5 w-2.5 h-2.5 rounded-full bg-red-500 ring-2 ring-[#F3F3F3]"></span>
            )}
          </button>
        </div>

        <AnimatePresence
          onExitComplete={() => {
            // Open notifications once the account drawer has slid away
            if (pendingNotification.current) {
              pendingNotification.current = false;
              setnotification(true);
            }
          }}
        >
          {profile && (
            <AccountMenu
              setProfile={setprofile}
              notificationCount={checkNotification ?? 0}
              onOpenNotifications={() => {
                pendingNotification.current = true;
                setprofile(false);
              }}
            />
          )}
        </AnimatePresence>

        {openmodal?.homecontainer && (
          <Homecontainermodal setprofile={setprofile} isPhone={isMobile} />
        )}

        <AnimatePresence>
          {openmodal?.searchcon && <SearchContainer isMobile={isMobile} />}
        </AnimatePresence>

        {cart && (
          <CartMenu
            img={DefaultImage}
            setcart={setcart}
            setcarttotal={setcarttotal}
          />
        )}
        {opennotification && (
          <NotificationMenu
            close={() => setnotification(false)}
            onUnreadChange={(delta) =>
              setchecknotify((prev) => Math.max(0, (prev ?? 0) + delta))
            }
            ref={notiref}
          />
        )}
      </nav>
      <CookieConsent
        location="bottom"
        buttonText="I Understand"
        cookieName="AllowCookie"
        style={{ background: "lightgray", color: "black" }}
        buttonStyle={{
          color: "white",
          fontSize: "13px",
          backgroundColor: "#495464",
          borderRadius: "10px",
        }}
        expires={150}
      >
        This website uses cookies to enhance the user experience.{" "}
        <Link
          href={"/privacyandpolicy"}
          style={{ fontSize: "10px", textDecoration: "underline" }}
        >
          See Privacy And Policy Page
        </Link>
      </CookieConsent>
    </>
  );
}
const CategoriesContainer = (props: {
  setopen: React.Dispatch<React.SetStateAction<boolean>>;
}) => {
  const [allcate, setallcate] = useState<Array<CateogoryState>>();
  const [loading, setloading] = useState(false);
  const router = useRouter();
  const { setopen } = props;

  const fetchcate = useCallback(async () => {
    setloading(true);
    const request = await ApiRequest("/api/categories", undefined, "GET");
    if (request.success) {
      setallcate(request.data);
    }
    setloading(false);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- starts a request; the loading flag is set as it begins
    fetchcate();
    document.body.style.overflow = "hidden";
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setopen(false);
    };
    window.addEventListener("keydown", handleKey);
    return () => {
      document.body.style.overflow = "auto";
      window.removeEventListener("keydown", handleKey);
    };
  }, [fetchcate, setopen]);

  const go = (url: string) => {
    router.push(url);
    router.refresh();
    if (isTouchOrPhoneWidth()) setopen(false);
  };

  // Auto-filled lists (popular, latest) show as quick links; the rest as columns
  const quickLinks =
    allcate?.filter((i) => i.type === "latest" || i.type === "popular") ?? [];
  const columns =
    allcate?.filter((i) => i.type !== "latest" && i.type !== "popular") ?? [];

  return (
    <div
      onMouseLeave={() => props.setopen(false)}
      className="categories__container absolute top-full left-0 z-99 w-full max-h-[calc(100vh-3.75rem)] overflow-y-auto overflow-x-hidden bg-white border-t border-slate-200 shadow-xl"
    >
      <div className="w-full max-w-7xl mx-auto px-4 sm:px-8 pt-5 pb-10 flex flex-col gap-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-widest text-slate-500">
            Shop by category
          </h2>
          <button
            type="button"
            onClick={() => props.setopen(false)}
            className="p-1.5 rounded-full text-slate-500 hover:bg-slate-100 transition-colors"
            aria-label="Close categories"
          >
            <CloseVector width="20px" height="20px" />
          </button>
        </div>

        {loading ? (
          <>
            <div className="flex flex-wrap gap-2">
              {[...Array(3)].map((_, idx) => (
                <div
                  key={idx}
                  className="w-32 h-10 rounded-full bg-slate-100 animate-pulse"
                />
              ))}
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-8 gap-y-8">
              {[...Array(4)].map((_, idx) => (
                <div key={idx} className="flex flex-col gap-3 animate-pulse">
                  <div className="w-2/3 h-5 bg-slate-200 rounded-sm" />
                  <div className="w-full h-4 bg-slate-100 rounded-sm" />
                  <div className="w-4/5 h-4 bg-slate-100 rounded-sm" />
                  <div className="w-3/5 h-4 bg-slate-100 rounded-sm" />
                </div>
              ))}
            </div>
          </>
        ) : !allcate || allcate.length === 0 ? (
          <div className="w-full flex flex-col items-center justify-center gap-3 py-16 text-center">
            <span className="w-14 h-14 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center">
              <FontAwesomeIcon icon={faLayerGroup} className="text-xl" />
            </span>
            <h3 className="text-base font-semibold text-slate-700">
              No categories yet
            </h3>
            <p className="text-sm text-slate-500 max-w-sm">
              Check back soon, or browse everything we have.
            </p>
            <button
              type="button"
              onClick={() => go("/product?all=1")}
              className="mt-1 h-10 px-5 rounded-full text-sm font-semibold bg-slate-900 text-white hover:bg-slate-800 transition-colors"
            >
              Shop all products
            </button>
          </div>
        ) : (
          <>
            {/* Quick links */}
            <div className="flex flex-wrap gap-2">
              <QuickLink
                icon={faLayerGroup}
                label="All products"
                onClick={() => go("/product?all=1")}
                primary
              />
              {quickLinks.map((item) => (
                <QuickLink
                  key={item.id}
                  icon={item.type === "popular" ? faFire : faClock}
                  label={item.name}
                  onClick={() => go(`/product?pid=${item.id}`)}
                />
              ))}
            </div>

            {/* Category columns */}
            {columns.length > 0 && (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-8 gap-y-8 max-small_phone:grid-cols-1">
                {columns.map((i) => {
                  const subs = i.subcategories.filter((s) => !s.isExpired);
                  return (
                    <div
                      key={i.id}
                      className="category flex flex-col gap-2 min-w-0"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          go(
                            `/product?${i.type === "normal" ? `pid=${i.id}` : `ppid=${i.id}`}`,
                          )
                        }
                        className="category_header group flex items-center gap-2 text-left pb-2 border-b border-slate-200"
                      >
                        <span className="text-sm font-bold text-slate-900 group-hover:text-slate-600 wrap-break-word">
                          {i.name}
                        </span>
                        {i.type === "sale" && (
                          <span className="shrink-0 text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-sm border border-red-200 text-red-600">
                            Sale
                          </span>
                        )}
                        <FontAwesomeIcon
                          icon={faArrowRight}
                          className="ml-auto text-[10px] text-slate-300 group-hover:text-slate-600 group-hover:translate-x-0.5 transition"
                        />
                      </button>
                      {subs.length > 0 && (
                        <ul className="category_subheader flex flex-col">
                          {subs.map((sub) => (
                            <li key={sub.id}>
                              <button
                                type="button"
                                onClick={() =>
                                  go(
                                    `/product?pid=${i.id}${
                                      sub.type === "normal"
                                        ? `&cid=${sub.id}`
                                        : `&promoid=${sub.pid}`
                                    }`,
                                  )
                                }
                                className="subcategory w-full text-left text-sm text-slate-600 py-1.5 hover:text-slate-900 hover:underline underline-offset-4 transition-colors wrap-break-word"
                              >
                                {sub.name}
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

function QuickLink({
  icon,
  label,
  onClick,
  primary,
}: {
  icon: IconDefinition;
  label: string;
  onClick: () => void;
  primary?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-2 h-10 px-4 rounded-full text-sm font-semibold border transition-colors ${
        primary
          ? "bg-slate-900 text-white border-slate-900 hover:bg-slate-800"
          : "bg-white text-slate-700 border-slate-300 hover:border-slate-900 hover:text-slate-900"
      }`}
    >
      <FontAwesomeIcon icon={icon} className="text-xs" />
      {label}
    </button>
  );
}
interface Subinventorymenuprops {
  data: {
    value: string;
    opencon: string;
  }[];
  open?: string;
  type?: "product" | "banner" | "promotion";
  index?: number;
  style?: CSSProperties;
  stock?: number;
  stocktype?: string;
  stockaction?: () => void;
  reloaddata?: () => void;
}
enum actiontype {
  EDIT = "Edit",
  STOCK = "Stock",
  DELETE = "DELETE",
}

const DROPDOWN_CLASSNAMES = {
  base: "before:bg-white/10",
  content:
    "p-1.5 border border-gray-200 bg-white/95 backdrop-blur-xl shadow-xl rounded-xl",
};

const ITEM_CLASSES = {
  base: [
    "rounded-lg",
    "text-xs md:text-sm",
    "transition-all",
    "duration-200",
    "data-[hover=true]:bg-linear-to-r",
    "data-[hover=true]:from-indigo-50",
    "data-[hover=true]:via-purple-50",
    "data-[hover=true]:to-blue-50",
    "data-[hover=true]:text-indigo-700",
    "data-[hover=true]:scale-[1.02]",
    "data-[hover=true]:shadow-xs",
    "py-2.5 md:py-3",
    "px-3 md:px-4",
    "my-0.5",
    "cursor-pointer",
  ],
};

const TRIGGER_STYLE_TYPE: CSSProperties = { minWidth: "20px" };

const BUTTON_CLASS_TYPE =
  "group relative overflow-hidden font-bold transition-all duration-300 bg-linear-to-br from-white to-gray-50 hover:from-gray-50 hover:to-gray-100 text-gray-700 border-2 border-gray-300 hover:border-indigo-500 hover:shadow-lg hover:shadow-indigo-100 min-w-9 md:min-w-11 h-9 md:h-11 px-1.5 md:px-2.5 shadow-md hover:scale-105 active:scale-95 rounded-xl md:rounded-2xl before:absolute before:inset-0 before:bg-linear-to-r before:from-transparent before:via-white/20 before:to-transparent before:translate-x-[-200%] hover:before:translate-x-[200%] before:transition-transform before:duration-700";

const BUTTON_CLASS_CREATE =
  "group relative overflow-hidden font-bold transition-all duration-300 bg-linear-to-br from-green-500 via-emerald-500 to-teal-600 hover:from-green-600 hover:via-emerald-600 hover:to-teal-700 text-white shadow-lg hover:shadow-2xl hover:shadow-emerald-500/50 hover:scale-105 active:scale-95 min-w-27.5 md:min-w-35 h-9 md:h-11 text-xs md:text-sm rounded-xl md:rounded-2xl before:absolute before:inset-0 before:bg-linear-to-r before:from-transparent before:via-white/20 before:to-transparent before:translate-x-[-200%] hover:before:translate-x-[200%] before:transition-transform before:duration-700";

const ICON_MAP: Record<string, IconDefinition> = {
  Product: faBox,
  Category: faFolder,
  Banner: faImage,
  Promotion: faTags,
  Edit: faPenToSquare,
  Stock: faBoxesStacked,
  DELETE: faTrashCan,
};

const COLOR_MAP: Record<string, string> = {
  Product: "text-blue-600",
  Category: "text-purple-600",
  Banner: "text-green-600",
  Promotion: "text-orange-600",
  Edit: "text-blue-600",
  Stock: "text-emerald-600",
  DELETE: "text-red-600",
};

export const SubInventoryMenu = memo((props: Subinventorymenuprops) => {
  const setopenmodal = useGlobalStore((s) => s.setopenmodal);
  const setglobalindex = useGlobalStore((s) => s.setglobalindex);
  const setproduct = useGlobalStore((s) => s.setproduct);
  const setbanner = useGlobalStore((s) => s.setbanner);
  const setpromotion = useGlobalStore((s) => s.setpromotion);

  const {
    index: itemIndex,
    type,
    stock,
    stocktype,
    stockaction,
    reloaddata,
  } = props;

  const handleClick = useCallback(
    (obj: { value: string; opencon: string }) => {
      const index = itemIndex as number;

      if (type === "product" || type === "banner" || type === "promotion") {
        if (obj.value === actiontype.EDIT) {
          setglobalindex((previndex) => ({
            ...previndex,
            [type === "product"
              ? "producteditindex"
              : type === "banner"
                ? "bannereditindex"
                : "promotioneditindex"]: index,
          }));
          setopenmodal((prev) => ({ ...prev, [obj.opencon]: true }));
        } else if (obj.value === actiontype.STOCK && stockaction) {
          if (stocktype?.includes("stock"))
            setproduct((prev) => ({ ...prev, stock: stock, id: index }));
          stockaction();
        } else {
          setopenmodal((prev) => ({
            ...prev,
            confirmmodal: {
              ...prev.confirmmodal,
              index: index,
              type: type,
              open: true,
              onDelete: () => {
                reloaddata?.();
              },
            },
          }));
        }
      } else {
        if (obj.opencon === "createProduct") {
          setproduct(Productinitailizestate);
          setglobalindex((prev) => ({ ...prev, producteditindex: -1 }));
        } else if (obj.opencon === "createBanner") {
          setglobalindex((prev) => ({ ...prev, bannereditindex: -1 }));
          setbanner(BannerInitialize);
        } else if (obj.opencon === "createPromotion") {
          setpromotion(PromotionInitialize);
          setglobalindex((prev) => ({ ...prev, promotioneditindex: -1 }));
        }
        setopenmodal((prev) => ({ ...prev, [obj.opencon]: true }));
      }
    },
    [
      itemIndex,
      type,
      stock,
      stocktype,
      stockaction,
      reloaddata,
      setglobalindex,
      setopenmodal,
      setproduct,
      setbanner,
      setpromotion,
    ],
  );
  const { isMobile } = useScreenSize();
  const [mobileOpen, setMobileOpen] = useState(false);

  const trigger = (
    <Button
      color={props.type ? "default" : "success"}
      variant="solid"
      onPress={isMobile ? () => setMobileOpen(true) : undefined}
      endContent={
        !props.type ? (
          <FontAwesomeIcon
            icon={faPlus}
            className="text-xs md:text-sm font-bold text-white drop-shadow-xs"
          />
        ) : undefined
      }
      style={props.type ? TRIGGER_STYLE_TYPE : undefined}
      className={props.type ? BUTTON_CLASS_TYPE : BUTTON_CLASS_CREATE}
    >
      {props.type ? (
        <FontAwesomeIcon
          icon={faEllipsisVertical}
          className="text-lg md:text-xl text-gray-600 group-hover:text-indigo-600 transition-all duration-200 group-hover:scale-110"
        />
      ) : (
        <div className="flex items-center gap-2 relative z-10">
          <FontAwesomeIcon
            icon={faWandMagicSparkles}
            className="text-[10px] md:text-xs animate-pulse"
          />
          <span className="hidden md:inline font-extrabold tracking-wide uppercase text-xs">
            Action
          </span>
          <span className="md:hidden font-extrabold tracking-wide uppercase text-xs">
            New
          </span>
        </div>
      )}
    </Button>
  );

  // On phones, show the actions in a sheet centered on the screen
  if (isMobile) {
    return (
      <>
        {trigger}
        <Modal
          isOpen={mobileOpen}
          onOpenChange={setMobileOpen}
          placement="center"
          backdrop="opaque"
          size="xs"
          hideCloseButton
          classNames={{ base: "mx-4 rounded-2xl" }}
        >
          <ModalContent>
            {(onClose) => (
              <>
                <ModalHeader className="pb-1 text-sm font-bold uppercase tracking-wide text-gray-500">
                  Actions
                </ModalHeader>
                <ModalBody className="gap-1 px-3 pb-3">
                  {props.data.map((item) => (
                    <button
                      key={item.opencon}
                      type="button"
                      onClick={() => {
                        onClose();
                        handleClick(item);
                      }}
                      className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold tracking-wide transition-colors active:bg-gray-100 ${
                        item.value === "DELETE"
                          ? "text-red-600 active:bg-red-50"
                          : "text-gray-800"
                      }`}
                    >
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gray-50">
                        <FontAwesomeIcon
                          icon={ICON_MAP[item.value] ?? faCircle}
                          className={`text-base ${COLOR_MAP[item.value] ?? "text-gray-500"}`}
                        />
                      </span>
                      {item.value}
                    </button>
                  ))}
                </ModalBody>
              </>
            )}
          </ModalContent>
        </Modal>
      </>
    );
  }

  return (
    <Dropdown classNames={DROPDOWN_CLASSNAMES} disableAnimation>
      <DropdownTrigger>{trigger}</DropdownTrigger>
      <DropdownMenu
        aria-label="Dynamic Actions"
        items={props.data}
        className="min-w-40 md:min-w-50"
        itemClasses={ITEM_CLASSES}
      >
        {(item) => (
          <DropdownItem
            key={item.opencon}
            onClick={() => handleClick(item)}
            textValue={item.value}
            startContent={
              <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-linear-to-br transition-all duration-200">
                <FontAwesomeIcon
                  icon={ICON_MAP[item.value] ?? faCircle}
                  className={`text-sm md:text-base ${COLOR_MAP[item.value] ?? "text-gray-500"}`}
                />
              </div>
            }
            className={`${
              item.value === "DELETE"
                ? "text-red-600 data-[hover=true]:bg-linear-to-r data-[hover=true]:from-red-50 data-[hover=true]:via-rose-50 data-[hover=true]:to-pink-50 data-[hover=true]:text-red-700"
                : ""
            }`}
          >
            <span className="font-semibold tracking-wide">{item.value}</span>
          </DropdownItem>
        )}
      </DropdownMenu>
    </Dropdown>
  );
});

SubInventoryMenu.displayName = "SubInventoryMenu";

export const NotificationMenu = forwardRef(
  (
    {
      notification,
      close,
      onUnreadChange,
    }: {
      notification?: NotificationType[];
      close: () => void;
      /** Keeps the navbar's unread dot in step with reads and deletes */
      onUnreadChange?: (delta: number) => void;
    },
    ref,
  ) => {
    const [notifydata, setnotifydata] = useState<
      NotificationType[] | undefined
    >(undefined);

    const [loading, setloading] = useState(false);
    const [page, setPage] = useState(1);
    const [loadmore, setloadmore] = useState(true);
    const notioffset = 3;
    const checkedIds = useRef<Set<number>>(new Set());

    const loadNotifications = useEffectEvent(() => {
      const getAllNotification = async () => {
        setloading(true);
        const result = await ApiRequest(
          `/api/users/notification?ty=detail&p=${page}&lt=${notioffset}`,
          undefined,
          "GET",
        );
        if (result.success) {
          if (result.data?.length === 0) {
            setloadmore(false);
          }
          setnotifydata((prev) => {
            const incoming: NotificationType[] = result.data ?? [];
            if (page === 1) {
              return notification ? [...incoming, ...notification] : incoming;
            }
            return prev ? [...prev, ...incoming] : incoming;
          });
        }
        setloading(false);
      };
      getAllNotification();
    });
    useEffect(() => {
      loadNotifications();
    }, [page]);

    useEffect(() => {
      document.body.style.overflowY = "hidden";
      return () => {
        document.body.style.overflowY = "auto";
      };
    }, []);

    const handleScroll = () => {
      const containerRef = ref as React.RefObject<HTMLDivElement | null> | null;

      if (!containerRef?.current || loading || !loadmore) return;
      const { scrollTop, scrollHeight, clientHeight } = containerRef.current;

      if (scrollTop + clientHeight >= scrollHeight - 5) {
        setPage((prev) => prev + 1);
      }
    };

    const handleChecked = async (n: NotificationType) => {
      const id = n.id as number;
      if (n.checked || checkedIds.current.has(id)) return;
      checkedIds.current.add(id);
      setnotifydata((prev) =>
        prev?.map((i) => (i.id === id ? { ...i, checked: true } : i)),
      );
      onUnreadChange?.(-1);
      const result = await CheckedNotification(id);
      if (!result.success) {
        // Not saved: show it as unread again
        checkedIds.current.delete(id);
        setnotifydata((prev) =>
          prev?.map((i) => (i.id === id ? { ...i, checked: false } : i)),
        );
        onUnreadChange?.(1);
      }
    };

    const handleDelete = async (n: NotificationType) => {
      const id = n.id as number;
      const makereq = await ApiRequest(
        "/api/users/notification",
        undefined,
        "DELETE",
        "JSON",
        {
          id,
        },
      );
      if (makereq.success) {
        if (!n.checked && !checkedIds.current.has(id)) onUnreadChange?.(-1);
        checkedIds.current.delete(id);
        setnotifydata((prev) => prev?.filter((i) => i.id !== id));
      } else {
        errorToast(makereq.message as string);
      }
    };

    return (
      <aside
        ref={ref as never}
        onScroll={() => {
          handleScroll();
        }}
        className="notification fixed sm:absolute inset-x-2 top-16 sm:inset-auto sm:right-2 sm:top-14 sm:w-87.5 max-h-[85vh] sm:h-100 z-150 flex flex-col gap-y-2 bg-white rounded-xl shadow-2xl border border-gray-200 overflow-x-hidden overflow-y-auto"
      >
        <div
          onClick={() => close()}
          className="w-fit h-fit sm:hidden absolute top-2.5 right-2.5 z-50 cursor-pointer p-1 rounded-full hover:bg-gray-100"
        >
          <CloseVector width="24px" height="24px" />
        </div>
        <h3 className="font-bold bg-white text-lg w-full sticky top-0 z-10 text-left p-3 border-b border-gray-200">
          Notifications
        </h3>

        <div className="w-full h-full flex flex-col gap-y-3 relative px-2 pb-3">
          {!notifydata?.length
            ? !loading && (
                <h3 className="font-normal text-sm w-full h-fit text-center py-6 text-gray-500">
                  No Notification
                </h3>
              )
            : notifydata.map((n) => (
                <div key={n.id} className="w-full relative group">
                  <Link href={n.link ?? ""}>
                    <div
                      onTouchStart={() => handleChecked(n)}
                      onMouseEnter={() => handleChecked(n)}
                      className="notification_item relative w-full h-fit flex flex-col gap-y-2 p-3 rounded-lg transition cursor-pointer hover:bg-gray-50 border border-gray-100 pr-9"
                    >
                      {!n.checked && (
                        <span className="w-2.5 h-2.5 bg-red-500 rounded-full absolute top-3 right-8"></span>
                      )}
                      <h3 className="font-bold text-base text-gray-900">
                        {n.type}
                      </h3>
                      <p className="text-sm text-gray-600 line-clamp-2">
                        {n.content}
                      </p>
                      <p className="text-xs text-gray-400">{n.createdAt}</p>
                    </div>
                  </Link>
                  <button
                    type="button"
                    onClick={() => handleDelete(n)}
                    className="absolute top-3 right-3 text-gray-400 hover:text-red-500 transition duration-200 cursor-pointer p-1"
                    aria-label="Delete notification"
                  >
                    <FontAwesomeIcon
                      icon={faTrash}
                      className={loading ? "animate-spin" : ""}
                    />
                  </button>
                </div>
              ))}

          {loading && (
            <Box
              sx={{ display: "flex", justifyContent: "center", height: "50px" }}
            >
              <CircularProgress />
            </Box>
          )}
        </div>
      </aside>
    );
  },
);
NotificationMenu.displayName = "NotificationMenu";
