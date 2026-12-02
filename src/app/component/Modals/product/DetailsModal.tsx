"use client";

import { ChangeEvent, KeyboardEvent, useState } from "react";
import { Input, Textarea } from "@heroui/react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCheck, faPlus, faXmark } from "@fortawesome/free-solid-svg-icons";
import { errorToast } from "@/src/app/component/Loading";
import { useGlobalStore } from "@/src/context/GlobalContext";

const fieldClasses = {
  label: "text-sm font-medium text-slate-700",
  inputWrapper: "border-slate-300 group-data-[focus=true]:border-slate-500",
};

const emptyDetail = { info_title: "", info_value: "" };

/**
 * Inline editor for a product's NORMAL details (title + description).
 * Adds a new detail when `productdetailindex` is -1, otherwise edits that one.
 */
export const DetailsModal = () => {
  const product = useGlobalStore((s) => s.product);
  const setproduct = useGlobalStore((s) => s.setproduct);
  const globalindex = useGlobalStore((s) => s.globalindex);
  const setglobalindex = useGlobalStore((s) => s.setglobalindex);
  const setopenmodal = useGlobalStore((s) => s.setopenmodal);
  const [detail, setdetail] = useState(emptyDetail);

  const index = globalindex.productdetailindex;
  const isEdit = index !== -1;

  // Load the chosen detail whenever the edited row changes
  const [syncedIndex, setSyncedIndex] = useState<number | null>(null);
  if (syncedIndex !== index) {
    setSyncedIndex(index);
    const existing = isEdit ? product.details[index] : undefined;
    setdetail(
      existing
        ? {
            info_title: existing.info_title,
            info_value: (existing.info_value[0] as string) ?? "",
          }
        : emptyDetail,
    );
  }

  const title = detail.info_title.trim();
  const value = detail.info_value.trim();
  const canSave = title.length > 0 && value.length > 0;

  const handleChange = (
    e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    setdetail((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const close = () => {
    setdetail(emptyDetail);
    setglobalindex((prev) => ({ ...prev, productdetailindex: -1 }));
    setopenmodal((prev) => ({ ...prev, productdetail: false }));
  };

  const handleSave = () => {
    if (!canSave) return;
    const isExist = product.details.some(
      (obj, idx) =>
        idx !== index &&
        obj.info_title.trim().toLowerCase() === title.toLowerCase(),
    );
    if (isExist) {
      errorToast("A detail with this title already exists");
      return;
    }

    const updated = {
      info_title: title,
      info_type: "NORMAL" as const,
      info_value: [value],
    };
    setproduct((prev) => ({
      ...prev,
      details: isEdit
        ? prev.details.map((obj, idx) =>
            idx === index ? { ...obj, ...updated } : obj,
          )
        : [...prev.details, updated],
    }));
    close();
  };

  // The editor sits inside the product <form>: Enter in the title must not
  // submit the whole product.
  const handleTitleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleSave();
    }
  };

  return (
    <div className="details_modal w-full rounded-xl border border-slate-300 bg-slate-50 p-4 flex flex-col gap-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h4 className="text-sm font-semibold text-slate-900">
            {isEdit ? "Edit detail" : "New detail"}
          </h4>
          <p className="text-xs text-slate-500 mt-0.5">
            Shown on the product page, e.g. Material: 100% cotton.
          </p>
        </div>
        <button
          type="button"
          onClick={close}
          aria-label="Close editor"
          className="w-8 h-8 shrink-0 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-white transition-colors"
        >
          <FontAwesomeIcon icon={faXmark} />
        </button>
      </div>

      <Input
        type="text"
        name="info_title"
        label="Title"
        labelPlacement="outside"
        placeholder="e.g. Material"
        value={detail.info_title}
        onChange={handleChange}
        onKeyDown={handleTitleKeyDown}
        variant="bordered"
        autoFocus
        classNames={{
          ...fieldClasses,
          inputWrapper: `${fieldClasses.inputWrapper} bg-white`,
        }}
      />
      <Textarea
        name="info_value"
        label="Description"
        labelPlacement="outside"
        placeholder="e.g. 100% organic cotton"
        value={detail.info_value}
        onChange={handleChange}
        variant="bordered"
        minRows={3}
        classNames={{
          ...fieldClasses,
          inputWrapper: `${fieldClasses.inputWrapper} bg-white`,
        }}
      />

      <div className="flex flex-row justify-end gap-2">
        <button
          type="button"
          onClick={close}
          className="h-10 px-4 rounded-lg text-sm font-semibold bg-white text-slate-700 border border-slate-300 hover:bg-slate-50 transition-colors max-small_phone:flex-1"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={handleSave}
          disabled={!canSave}
          className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-lg text-sm font-semibold bg-slate-900 text-white shadow-sm hover:bg-slate-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed max-small_phone:flex-1"
        >
          <FontAwesomeIcon
            icon={isEdit ? faCheck : faPlus}
            className="text-xs"
          />
          {isEdit ? "Save changes" : "Add detail"}
        </button>
      </div>
    </div>
  );
};
