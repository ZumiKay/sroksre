"use client";

import { CSSProperties, FormHTMLAttributes, ReactNode, useEffect } from "react";
import {
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Modal as HeroModal,
} from "@heroui/react";

interface ModalProps {
  header?: () => ReactNode;
  children: ReactNode;
  footer?: (onClose: () => void) => ReactNode;
  open: boolean;
  onPageChange?: (val: boolean) => void;
  closebtn?: boolean;
  style?: CSSProperties;
  scroll?: "normal" | "inside" | "outside";
  isForm?: FormHTMLAttributes<HTMLFormElement>;
  /** Allow closing by clicking the backdrop or pressing Escape. Default true. */
  isDismissable?: boolean;
  /**
   * Render children without the modal's own card (no background, shadow or
   * body padding) for content that already draws its own panel.
   */
  bare?: boolean;
  classNames?: {
    wrapper?: string;
    base?: string;
    body?: string;
    backdrop?: string;
  };
  placement?:
    | "center"
    | "auto"
    | "top"
    | "top-center"
    | "bottom"
    | "bottom-center";
  size?:
    | "xs"
    | "sm"
    | "md"
    | "lg"
    | "xl"
    | "2xl"
    | "3xl"
    | "4xl"
    | "5xl"
    | "full";
}
const isTextField = (el: Element | null): el is HTMLElement =>
  !!el &&
  (el.tagName === "TEXTAREA" ||
    (el.tagName === "INPUT" &&
      !["checkbox", "radio", "button", "submit", "range", "file"].includes(
        (el as HTMLInputElement).type,
      )) ||
    (el as HTMLElement).isContentEditable);

/**
 * On mobile the on-screen keyboard can cover the focused field inside a modal.
 * Scroll the focused field into view once the keyboard has opened (the visual
 * viewport shrinks), and again on focus for browsers that don't resize it.
 */
function useKeepFocusedFieldVisible(open: boolean) {
  useEffect(() => {
    if (!open || typeof window === "undefined") return;

    let timer: ReturnType<typeof setTimeout> | undefined;
    const reveal = (delay: number) => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const el = document.activeElement;
        if (isTextField(el) && el.closest("[role=dialog]")) {
          el.scrollIntoView({ block: "center", behavior: "smooth" });
        }
      }, delay);
    };

    const onFocusIn = (e: FocusEvent) => {
      if (isTextField(e.target as Element)) reveal(300);
    };
    const onViewportResize = () => reveal(50);

    document.addEventListener("focusin", onFocusIn);
    window.visualViewport?.addEventListener("resize", onViewportResize);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("focusin", onFocusIn);
      window.visualViewport?.removeEventListener("resize", onViewportResize);
    };
  }, [open]);
}

export function Modal({
  header,
  children,
  footer,
  open,
  size,
  onPageChange,
  closebtn,
  style,
  scroll,
  placement,
  isForm,
  isDismissable = true,
  bare = false,
  classNames,
}: ModalProps) {
  useKeepFocusedFieldVisible(open);
  const bodyClass = `overflow-y-auto ${bare ? "p-0 items-center" : ""} ${classNames?.body ?? ""}`;
  return (
    <HeroModal
      hideCloseButton={closebtn ? !closebtn : true}
      size={size ?? (bare ? "5xl" : "md")}
      isOpen={open}
      placement={placement ?? (bare ? "center" : undefined)}
      closeButton
      style={style}
      className="z-200 aria-hidden:false"
      scrollBehavior={scroll}
      isDismissable={isDismissable}
      isKeyboardDismissDisabled={!isDismissable}
      classNames={{
        wrapper: classNames?.wrapper,
        backdrop: classNames?.backdrop,
        base: `${
          bare
            ? "bg-transparent shadow-none w-auto max-w-[calc(100vw-0.5rem)]"
            : ""
        } ${classNames?.base ?? ""}`,
      }}
      onOpenChange={(open) => {
        onPageChange?.(open);
      }}
    >
      <ModalContent>
        {(onClose) => (
          <>
            {header && (
              <ModalHeader className="flex flex-col gap-1">
                {header()}
              </ModalHeader>
            )}
            {isForm ? (
              <form {...isForm}>
                <ModalBody className={bodyClass}>{children}</ModalBody>
                {footer && <ModalFooter>{footer(onClose)}</ModalFooter>}
              </form>
            ) : (
              <>
                <ModalBody className={bodyClass}>{children}</ModalBody>
                {footer && <ModalFooter>{footer(onClose)}</ModalFooter>}
              </>
            )}
          </>
        )}
      </ModalContent>
    </HeroModal>
  );
}
