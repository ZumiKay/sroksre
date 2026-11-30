"use client";
import {
  SetStateAction,
  useState,
  useEffect,
  DependencyList,
  useRef,
  useEffectEvent,
} from "react";
import { LoadingState } from "./GlobalContext";
import Error from "next/error";

type RequestMethod = "HEAD" | "GET" | "POST" | "PUT" | "DELETE";

export const ApiRequest = async (
  url: string,
  setloading?: React.Dispatch<SetStateAction<LoadingState>>,
  method: RequestMethod = "DELETE",
  datatype: "JSON" | "FILE" = "JSON",
  data?: unknown,
  revalidate?: string,
  retry: number = 0,
): Promise<{
  success: boolean;
  error?: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- every endpoint returns a different shape; callers narrow it
  data?: any;
  subtotal?: number;
  total?: number;
  extra?: number;
  totalpage?: number;
  lowstock?: number;
  valid?: boolean;
  totalfilter?: number;
  expirecount?: number;
  message?: string;
  isLimit?: boolean;
}> => {
  const maxRetries = retry;
  let lastError: { props?: string; message?: string } | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      // Set loading state on first attempt
      if (attempt === 0) {
        setloading?.((prev) => ({ ...prev, [method]: true }));
      }

      const requestOptions: RequestInit = {
        method,
        next: { tags: [revalidate ?? ""] },
      };
      if (data) {
        requestOptions.body = datatype === "JSON" ? JSON.stringify(data) : (data as BodyInit);
      }

      const response = await fetch(url, requestOptions);

      const responseJson = method === "HEAD" ? {} : await response.json();

      if (!response.ok) {
        throw new Error(responseJson.message ?? "Error Occured");
      }

      // Success - clear loading state
      setloading?.((prev) => ({ ...prev, [method]: false }));

      if (method === "GET" || method === "POST" || method === "PUT") {
        return {
          success: true,
          data: responseJson.data,
          subtotal: method === "GET" && responseJson?.subtotal,
          total: method === "GET" && responseJson?.total,
          extra: method === "GET" && responseJson?.extra,
          lowstock: method === "GET" && responseJson?.lowstock,
          totalpage: method === "GET" && responseJson?.totalpage,
          totalfilter: method === "GET" && responseJson?.totalfilter,
          valid: responseJson.valid ?? undefined,
          isLimit: method === "GET" && responseJson?.isLimit,
          expirecount: method === "GET" && responseJson?.expirecount,
          ...responseJson,
        };
      } else {
        return { success: true, message: responseJson.message };
      }
    } catch (caught) {
      const error = caught as { props?: string; message?: string };
      lastError = error;

      // If this was the last attempt, handle failure
      if (attempt >= maxRetries) {
        setloading?.((prev) => ({ ...prev, [method]: false }));
        return {
          success: false,
          error: error.props ?? "Error Occured",
          message: error.message ?? "Error Occured",
        };
      }

      // Wait before retrying with exponential backoff
      const delayMs = Math.min(1000 * Math.pow(2, attempt), 10000);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      console.log(`Retrying request (${attempt + 1}/${maxRetries})...`);
    }
  }

  // Fallback (should never reach here)
  setloading?.((prev) => ({ ...prev, [method]: false }));
  return {
    success: false,
    error: lastError?.props ?? "Error Occured",
    message: lastError?.message ?? "Error Occured",
  };
};

export function useDebounceEffect(
  fn: () => void,
  waitTime: number,
  deps?: DependencyList,
) {
  const run = useEffectEvent(fn);
  useEffect(() => {
    const t = setTimeout(() => {
      run();
    }, waitTime);

    return () => {
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the caller passes the list that restarts the timer
  }, deps);
}

/**
 * Runs an effect once per mounted component, also in React's development
 * Strict Mode, which mounts, unmounts and mounts every component again.
 */
export const useEffectOnce = (effect: () => void | (() => void)) => {
  const destroyFunc = useRef<void | (() => void)>(undefined);
  const effectCalled = useRef(false);
  const pendingDestroy = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const runEffect = useEffectEvent(effect);

  useEffect(() => {
    // Mounted again straight away (Strict Mode): keep the first run alive
    clearTimeout(pendingDestroy.current);
    pendingDestroy.current = undefined;

    // only execute the effect first time around
    if (!effectCalled.current) {
      effectCalled.current = true;
      destroyFunc.current = runEffect();
    }

    return () => {
      // Clean up one tick later, unless the component mounts again first
      pendingDestroy.current = setTimeout(() => {
        destroyFunc.current?.();
      }, 0);
    };
  }, []);
};

export const useClickOutside = (callback: () => void) => {
  const ref = useRef<HTMLDivElement | null>(null);

  const onOutside = useEffectEvent(callback);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        onOutside();
      }
    };

    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  return ref;
};

export const Delayloading = async (
  asyncFn: () => Promise<void>,
  setLoading: (loading: boolean) => void,
  delay: number = 3000,
) => {
  let timeoutId: NodeJS.Timeout | null = null;

  // Create a promise that sets loading to true after a delay
  const loadingTimeout = new Promise<void>((resolve) => {
    timeoutId = setTimeout(() => {
      setLoading(true);
      resolve();
    }, delay);
  });

  // Execute the async function and clear the timeout if it completes first
  const operationPromise = asyncFn().finally(() => {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
    setLoading(false);
  });

  // Wait for either the loading timeout or the async function to complete
  await Promise.race([loadingTimeout, operationPromise]);
};

/**
 * True on phones of any size (< 768px wide) and on touch-only devices such as
 * tablets. Read at event time, e.g. to close a menu after a tap.
 */
export const isTouchOrPhoneWidth = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(max-width: 767px), (hover: none)").matches;

export const useScreenSize = () => {
  const [screenSize, setScreenSize] = useState({
    isMobile: false,
    isTablet: false,
    isDesktop: false,
    isSmallDesktop: false,
  });

  useEffect(() => {
    // Only run on client-side
    if (typeof window === "undefined") return;

    const updateScreenSize = () => {
      setScreenSize({
        isMobile: window.innerWidth <= 432,
        isTablet: window.innerWidth >= 432 && window.innerWidth < 768,
        isDesktop: window.innerWidth >= 768,
        isSmallDesktop: window.innerWidth >= 768 && window.innerWidth < 850,
      });
    };

    // Initial call
    updateScreenSize();

    // Add resize listener
    window.addEventListener("resize", updateScreenSize);

    // Cleanup event listener on unmount
    return () => {
      window.removeEventListener("resize", updateScreenSize);
    };
  }, []);

  return screenSize;
};

export const useDetectKeyboardOpen = (
  minKeyboardHeight = 300,
  defaultValue = false,
) => {
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(defaultValue);

  useEffect(() => {
    const listener = () => {
      const newState =
        window.screen.height - minKeyboardHeight >
        (window?.visualViewport?.height ?? 0);
      if (isKeyboardOpen != newState) {
        setIsKeyboardOpen(newState);
      }
    };
    if (typeof visualViewport != "undefined") {
      window?.visualViewport?.addEventListener("resize", listener);
    }
    return () => {
      if (typeof visualViewport != "undefined") {
        window?.visualViewport?.removeEventListener("resize", listener);
      }
    };
  }, [isKeyboardOpen, minKeyboardHeight]);

  return isKeyboardOpen;
};
