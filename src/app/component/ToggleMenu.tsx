"use client";
import {
  CSSProperties,
  SubmitEvent,
  ReactNode,
  useCallback,
  useEffect,
  useState,
  useEffectEvent,
} from "react";
import "../globals.css";
import { useGlobalStore } from "@/src/context/GlobalContext";
import { AnimatePresence, motion } from "framer-motion";
import { GetProductName } from "../dashboard/inventory/varaint_action";
import { errorToast } from "./Loading";
import { Button, Input } from "@heroui/react";
import React from "react";
import { ProductInfo, VariantValueObjType } from "@/src/types/product.type";
import { SelectField, SelectOption } from "./SelectField";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCheck,
  faCheckCircle,
  faChevronDown,
  faCircleInfo,
  faFolder,
  faFolderOpen,
  faFolderTree,
  faList,
  faPalette,
  faPen,
  faPlus,
  faTrash,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";

export interface ToggleMenuProps {
  name: string;
  isAdmin: boolean;
  type?: string;
  data?: ProductInfo[];
  index?: number;
  paragraph?: {
    id?: number;
    title?: string;
    content: string;
  }[];
  /** Optional one-line explanation under the title. */
  hint?: string;
  /** Rendered on the right of the header, e.g. an "Add" button. */
  action?: ReactNode;
  /** Rendered under the list, e.g. an inline editor. */
  children?: ReactNode;
  /** Start expanded. Defaults to true for admins. */
  defaultOpen?: boolean;
}

/** A detail's values as display text (non-NORMAL details hold objects). */
const detailText = (detail: ProductInfo) =>
  (detail.info_value as Array<string | { val: string }>)
    .map((v) => (typeof v === "string" ? v : v?.val))
    .filter(Boolean)
    .join(", ");

function ToggleMenu(props: ToggleMenuProps) {
  const setproduct = useGlobalStore((s) => s.setproduct);
  const openmodal = useGlobalStore((s) => s.openmodal);
  const setopenmodal = useGlobalStore((s) => s.setopenmodal);
  const globalindex = useGlobalStore((s) => s.globalindex);
  const setglobalindex = useGlobalStore((s) => s.setglobalindex);
  const [open, setopen] = useState(props.defaultOpen ?? props.isAdmin);
  // Keep the panel open while it holds something (e.g. the inline editor)
  const isOpen = open || Boolean(props.children);

  const editingIndex = openmodal.productdetail
    ? globalindex.productdetailindex
    : -1;
  const count = props.paragraph?.length ?? props.data?.length ?? 0;
  const panelId = `toggle-${props.name.replace(/\s+/g, "-").toLowerCase()}`;

  const handleEdit = (index: number) => {
    setglobalindex((prev) => ({ ...prev, productdetailindex: index }));
    setopenmodal((prev) => ({ ...prev, productdetail: true }));
    setopen(true);
  };
  const handleDelete = (index: number) => {
    setproduct((prev) => ({
      ...prev,
      details: prev.details.filter((_, idx) => idx !== index),
    }));
    // Indexes shift after a delete, so close any open editor
    setglobalindex((prev) => ({ ...prev, productdetailindex: -1 }));
    setopenmodal((prev) => ({ ...prev, productdetail: false }));
  };

  return (
    <section className="toggle__container w-full rounded-xl border border-slate-200 bg-white">
      {/* Header */}
      <div className="flex items-center gap-2 p-3 sm:p-4">
        <button
          type="button"
          onClick={() => setopen((prev) => !prev)}
          aria-expanded={isOpen}
          aria-controls={panelId}
          className="togglebtn flex-1 min-w-0 flex items-center gap-3 text-left rounded-lg -m-1 p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300"
        >
          <span
            aria-hidden="true"
            className="inline-flex items-center justify-center shrink-0 w-9 h-9 rounded-lg bg-slate-100 text-slate-600"
          >
            <FontAwesomeIcon icon={faList} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <span className="text-sm font-semibold text-slate-900 truncate">
                {props.name}
              </span>
              {count > 0 && (
                <span className="shrink-0 text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                  {count}
                </span>
              )}
            </span>
            {props.hint && (
              <span className="block text-xs text-slate-500 mt-0.5">
                {props.hint}
              </span>
            )}
          </span>
          <FontAwesomeIcon
            icon={faChevronDown}
            aria-hidden="true"
            className={`shrink-0 text-xs text-slate-400 transition-transform duration-200 ${
              isOpen ? "rotate-180" : ""
            }`}
          />
        </button>
        {props.action}
      </div>

      {/* Body */}
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            id={panelId}
            key="panel"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeInOut" }}
            className="overflow-hidden"
          >
            <div className="detailheader border-t border-slate-200 p-3 sm:p-4 flex flex-col gap-3">
              {props.paragraph ? (
                props.paragraph.map((i, idx) => (
                  <div
                    key={i.id ?? i.title ?? idx}
                    className="w-full flex flex-col gap-1.5"
                  >
                    {i.title && (
                      <h4 className="text-sm font-semibold text-slate-900 wrap-break-word">
                        {i.title}
                      </h4>
                    )}
                    <p className="text-sm leading-relaxed text-slate-600 whitespace-pre-line wrap-break-word">
                      {i.content}
                    </p>
                  </div>
                ))
              ) : count === 0 ? (
                <div className="w-full py-6 flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-slate-200 bg-slate-50 text-center">
                  <FontAwesomeIcon
                    icon={faCircleInfo}
                    className="text-lg text-slate-400"
                  />
                  <p className="text-sm font-medium text-slate-700">
                    No details yet
                  </p>
                  {props.isAdmin && (
                    <p className="text-xs text-slate-500 max-w-xs">
                      Add things like material, fit or care instructions.
                    </p>
                  )}
                </div>
              ) : (
                <ul className="w-full flex flex-col divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {props.data?.map((obj, index) => {
                    const isEditing = editingIndex === index;
                    const editable = obj.info_type === "NORMAL";
                    return (
                      <li
                        key={obj.id ?? `${obj.info_title}-${index}`}
                        className={`flex items-start gap-3 px-3 py-2.5 transition-colors ${
                          isEditing
                            ? "bg-slate-50 ring-1 ring-inset ring-slate-900 rounded-lg"
                            : ""
                        }`}
                      >
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-medium uppercase tracking-wide text-slate-500 wrap-break-word">
                            {obj.info_title}
                          </p>
                          <p className="text-sm text-slate-900 mt-0.5 whitespace-pre-line wrap-break-word">
                            {detailText(obj) || "—"}
                          </p>
                        </div>
                        {props.isAdmin && (
                          <div className="shrink-0 flex items-center gap-1">
                            {editable && (
                              <button
                                type="button"
                                onClick={() => handleEdit(index)}
                                aria-label={`Edit ${obj.info_title}`}
                                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                              >
                                <FontAwesomeIcon
                                  icon={faPen}
                                  className="text-xs"
                                />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDelete(index)}
                              aria-label={`Delete ${obj.info_title}`}
                              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                            >
                              <FontAwesomeIcon
                                icon={faTrash}
                                className="text-xs"
                              />
                            </button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
              {props.children}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

export const ToggleMenuComponent = React.memo(ToggleMenu);

export default ToggleMenuComponent;

export interface ToggleDownMenuProps {
  style?: CSSProperties;
  children: ReactNode;
  open: boolean;
}

export const ToggleDownMenu = React.memo(function ToggleDownMenu(
  props: ToggleDownMenuProps,
) {
  return (
    <div
      style={{ ...props.style, display: !props.open ? "none" : "" }}
      className="toggleDownMenu__container w-full h-[75vh] flex flex-col items-start gap-y-5 pl-2 overflow-y-auto overflow-x-hidden bg-linear-to-b from-gray-50 to-white rounded-xl p-4 border-2 border-gray-200 shadow-inner"
    >
      {props.children}
    </div>
  );
});

export interface AddSubCategoryMenuProps {
  index: number;
}

export const AddSubCategoryMenu = React.memo(function AddSubCategoryMenu({
  index,
}: AddSubCategoryMenuProps) {
  const category = useGlobalStore((s) => s.category);
  const setcategory = useGlobalStore((s) => s.setcategory);
  const setopenmodal = useGlobalStore((s) => s.setopenmodal);
  const allData = useGlobalStore((s) => s.allData);
  const [name, setname] = useState("");
  const [editIdx, setedit] = useState(-1);

  // On open, load the category being edited
  const loadCategory = useEffectEvent(() => {
    if (index !== -1 && allData?.category) setcategory(allData.category[index]);
  });
  useEffect(() => {
    loadCategory();
  }, []);

  const handleAdd = (e: SubmitEvent) => {
    e.preventDefault();
    const updatecate = [...category.subcategories];
    const isExist = updatecate.some((i) => i.name === name);
    if (isExist) {
      errorToast("Cateogory Exist");
      return;
    }
    if ((name.length > 0 && editIdx < 0) || updatecate.length === 0) {
      updatecate.push({ name: name, type: "normal" });
    } else {
      updatecate[editIdx].name = name;
    }
    setname("");
    setedit(-1);
    setcategory((prev) => ({ ...prev, subcategories: updatecate }));
  };

  const handleCancel = useCallback(() => {
    const deletesub = { ...category };
    deletesub.subcategories = [];
    setname("");
    setedit(-1);
    setcategory(deletesub);
    setopenmodal((prev) => ({ ...prev, addsubcategory: false }));
  }, [category, setcategory, setopenmodal]);
  const handleDelete = useCallback(
    (idx: number) => {
      const subcate = [...category.subcategories];
      subcate.splice(idx, 1);
      setcategory((prev) => ({ ...prev, subcategories: subcate }));
    },
    [category.subcategories, setcategory],
  );
  return (
    <div className="AddSubCategory_menu w-full h-fit p-6 flex flex-col justify-center gap-y-6 transition rounded-2xl bg-linear-to-br from-white to-indigo-50 border-2 border-indigo-200 shadow-lg">
      <div className="flex items-center gap-3 pb-2 border-b-2 border-indigo-200">
        <FontAwesomeIcon
          icon={faFolderTree}
          className="text-2xl text-indigo-500"
        />
        <h2 className="text-xl font-bold text-gray-800">Subcategories</h2>
        {category.subcategories?.length > 0 && (
          <span className="ml-auto text-sm font-semibold px-3 py-1 rounded-full bg-indigo-500 text-white">
            {category.subcategories.length}
          </span>
        )}
      </div>

      <div className="subcategory_list flex flex-row flex-wrap gap-3 p-4 place-content-start h-full max-h-40 overflow-y-auto bg-white rounded-xl border-2 border-gray-200 shadow-inner">
        {category.subcategories?.length === 0 ? (
          <div className="w-full h-20 flex items-center justify-center text-gray-400 text-sm">
            <div className="flex flex-col items-center gap-2">
              <FontAwesomeIcon icon={faFolderOpen} className="text-3xl" />
              <p>No subcategories yet</p>
            </div>
          </div>
        ) : (
          category.subcategories?.map((cat, index) => (
            <motion.div
              key={index}
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.8, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className={`subcategory relative text-sm font-bold p-3 rounded-xl w-fit h-fit max-w-35 wrap-break-word cursor-pointer transition-all duration-200 shadow-md hover:shadow-lg group ${
                editIdx === index
                  ? "bg-linear-to-r from-indigo-500 to-purple-600 text-white scale-105"
                  : "bg-linear-to-r from-gray-50 to-gray-100 text-gray-800 hover:from-indigo-100 hover:to-purple-100"
              }`}
            >
              <h3
                onClick={() => {
                  setedit((prev) => (prev === index ? -1 : index));
                  setname(
                    index === editIdx ? "" : category.subcategories[index].name,
                  );
                }}
                className="subcategory__name text-sm font-semibold flex items-center gap-2"
              >
                <FontAwesomeIcon
                  icon={faFolder}
                  className={
                    editIdx === index ? "text-white" : "text-indigo-500"
                  }
                />
                {cat.name}
              </h3>
              <button
                onClick={() => {
                  handleDelete(index);
                }}
                className="absolute -right-2 -top-2 w-6 h-6 rounded-full bg-linear-to-r from-red-500 to-pink-600 text-white flex items-center justify-center transition-all duration-200 hover:from-red-600 hover:to-pink-700 hover:scale-110 shadow-md opacity-0 group-hover:opacity-100"
              >
                <FontAwesomeIcon icon={faXmark} className="text-xs" />
              </button>
            </motion.div>
          ))
        )}
      </div>

      <form
        onSubmit={handleAdd}
        className="subcategoryform w-full h-full flex flex-col gap-y-4 bg-white rounded-xl p-4 border-2 border-gray-200 shadow-md"
      >
        <div className="flex items-center gap-2 mb-2">
          <FontAwesomeIcon
            icon={editIdx < 0 ? faPlus : faPen}
            className="text-lg text-indigo-500"
          />
          <h3 className="text-base font-bold text-gray-800">
            {editIdx < 0 ? "Add New Subcategory" : "Edit Subcategory"}
          </h3>
        </div>
        <Input
          size="lg"
          type="text"
          variant="bordered"
          className="subcate_name w-full"
          label="Subcategory Name"
          placeholder="Enter subcategory name"
          value={name}
          onChange={(e) => {
            setname(e.target.value);
          }}
          classNames={{
            label: "text-gray-700 font-semibold",
            input: "bg-gray-50",
          }}
          required
        />
        <div className="w-full h-fit flex flex-row items-center gap-3">
          <button
            type="submit"
            disabled={name.length === 0}
            className={`w-full h-10 rounded-xl font-bold text-sm transition-all duration-300 shadow-md flex items-center justify-center gap-2 ${
              name.length === 0
                ? "bg-gray-300 text-gray-500 cursor-not-allowed"
                : editIdx < 0
                  ? "bg-linear-to-r from-green-500 to-emerald-600 text-white hover:from-green-600 hover:to-emerald-700 hover:shadow-lg hover:scale-105"
                  : "bg-linear-to-r from-blue-500 to-purple-600 text-white hover:from-blue-600 hover:to-purple-700 hover:shadow-lg hover:scale-105"
            }`}
          >
            <FontAwesomeIcon icon={editIdx < 0 ? faPlus : faCheck} />
            <span>{editIdx < 0 ? "Add" : "Update"}</span>
          </button>
          <button
            type="button"
            onClick={() => handleCancel()}
            className="w-full h-10 rounded-xl font-bold text-sm transition-all duration-300 shadow-md flex items-center justify-center gap-2 bg-linear-to-r from-gray-500 to-gray-700 text-white hover:from-gray-600 hover:to-gray-800 hover:shadow-lg hover:scale-105"
          >
            <FontAwesomeIcon icon={faXmark} />
            <span>Clear All</span>
          </button>
        </div>
      </form>
    </div>
  );
});

export interface ToggleSelectProps {
  type: "color" | "size" | "text" | "pcate" | "ccate";
  title: string;
  data: Array<string> | VariantValueObjType[];
  clickfunction?: (idx: number, type: string) => void;
  selected?: string[];
  promo?: boolean;
  onClear?: (
    data: string[] | VariantValueObjType[],
    selectedvalue: string[],
    promo?: boolean,
    type?: string,
  ) => void;
}

export const ToggleSelect = React.memo(function ToggleSelect({
  type,
  data,
  title,
  clickfunction,
  selected,
  onClear,
  promo,
}: ToggleSelectProps) {
  const [open, setopen] = useState(false);
  return (
    <motion.div
      initial={{ height: "100%" }}
      whileHover={{ scale: 1.01, borderColor: "#6366f1" }}
      whileTap={{ scale: 0.99 }}
      animate={open ? { height: "100%" } : {}}
      transition={{ duration: 0.2 }}
      className="toggleselect w-full h-fit rounded-xl border-2 border-gray-300 flex flex-col items-start gap-y-3 relative shadow-md hover:shadow-lg transition-shadow duration-300 bg-white overflow-hidden"
    >
      <div
        onClick={() => setopen(!open)}
        className="title h-fit text-lg font-semibold w-full text-left cursor-pointer p-4 flex flex-row items-center justify-between bg-linear-to-r from-gray-50 to-white hover:from-indigo-50 hover:to-purple-50 transition-all duration-300 border-b-2 border-gray-200"
      >
        <div className="w-full h-full flex items-center gap-2">
          {type === "color" ? (
            selected ? (
              <>
                <FontAwesomeIcon icon={faPalette} className="text-indigo-500" />
                <span>Clear Color</span>
              </>
            ) : (
              <>
                <FontAwesomeIcon icon={faPalette} className="text-indigo-500" />
                <span>Color</span>
              </>
            )
          ) : selected ? (
            data.some((i) => selected.includes(i as string)) ? (
              <div className="w-fit h-fit flex items-center gap-2">
                <FontAwesomeIcon
                  icon={faCheckCircle}
                  className="text-green-500"
                />
                <div>
                  <p className="font-bold text-green-600 text-sm">Selected</p>
                  <p className="text-gray-700">{title}</p>
                </div>
              </div>
            ) : (
              <>
                <FontAwesomeIcon icon={faList} className="text-indigo-500" />
                <span>{title}</span>
              </>
            )
          ) : (
            <>
              <FontAwesomeIcon icon={faList} className="text-indigo-500" />
              <span>{title}</span>
            </>
          )}
        </div>
        {selected &&
          data.some((i) =>
            selected.includes(typeof i === "string" ? i : i.val),
          ) && (
            <Button
              onPress={() => {
                onClear?.(data, selected, promo, type);
              }}
              size="sm"
              variant="bordered"
              color="danger"
              className="hover:scale-105 transition-transform duration-200"
            >
              <FontAwesomeIcon icon={faXmark} />
              Clear
            </Button>
          )}
      </div>

      {open && (
        <div className="w-full max-h-50 overflow-y-auto scrollbar-thin scrollbar-thumb-indigo-500 scrollbar-track-gray-200 bg-gray-50 p-2">
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="selectitem_container grid grid-cols-3 gap-y-3 h-full w-fit gap-x-3 p-2 transition-all"
          >
            {data.map((i, idx) => (
              <motion.div
                key={idx}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.2, delay: idx * 0.03 }}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                className={`selectitem min-w-12.5 rounded-xl cursor-pointer w-fit h-fit wrap-break-word border-2 p-2 transition-all duration-300 shadow-xs hover:shadow-md ${
                  selected?.includes(typeof i === "string" ? i : i.val)
                    ? "bg-linear-to-r from-indigo-500 to-purple-600 border-indigo-600 text-white scale-105"
                    : "bg-white border-gray-300 hover:border-indigo-400"
                }`}
                onClick={() => {
                  clickfunction?.(idx, type);
                }}
              >
                {" "}
                {type === "color" && typeof i !== "string" ? (
                  <div className="w-fit h-fit flex flex-row gap-x-2 p-2 items-center justify-center rounded-lg">
                    <div
                      className={`colorplattet w-8 h-8 rounded-full border-2 border-white shadow-md`}
                      style={
                        i
                          ? {
                              backgroundColor: i.val,
                              backgroundPosition: "center",
                            }
                          : {}
                      }
                    ></div>
                    {i.name && (
                      <div className="text-base w-fit h-fit font-semibold">
                        {" "}
                        {i.name}{" "}
                      </div>
                    )}
                  </div>
                ) : (
                  <h3 className="label w-fit h-fit text-base text-center font-semibold">
                    {i as string}
                  </h3>
                )}
                {selected?.includes(typeof i === "string" ? i : i.val) && (
                  <FontAwesomeIcon icon={faCheck} className="text-xs ml-1" />
                )}
              </motion.div>
            ))}
          </motion.div>
        </div>
      )}
    </motion.div>
  );
});

const searchProducts = async (
  query: string,
  excludeId?: number,
): Promise<SelectOption[]> => {
  const searchreq = await GetProductName(query);
  return (searchreq.data ?? [])
    .filter((i) => i.id !== excludeId)
    .map((i) => ({ label: i.name, value: i.id.toString() }));
};

export const SearchAndMultiSelect = React.memo(function SearchAndMultiSelect() {
  const product = useGlobalStore((s) => s.product);
  const setproduct = useGlobalStore((s) => s.setproduct);

  const [selected, setselected] = useState<SelectOption[]>([]);

  // Show the product's related items whenever that list changes
  const [syncedRelated, setSyncedRelated] = useState<
    typeof product.relatedproduct | null
  >(null);
  if (syncedRelated !== product.relatedproduct) {
    setSyncedRelated(product.relatedproduct);
    if (product.relatedproduct) {
      setselected(
        product.relatedproduct.map((i) => ({
          label: i.name,
          value: i.id.toString(),
        })),
      );
    }
  }

  const handleSelectChange = (val: SelectOption[]) => {
    setselected(val);
    setproduct((prev) => ({
      ...prev,
      relatedproductid: val.map((i) => Number(i.value)),
    }));
  };

  return (
    <SelectField
      selectionMode="multiple"
      placeholder="Search product name"
      value={selected.filter((i) => i.value !== product.id?.toString())}
      loadOptions={(query) => searchProducts(query, product.id)}
      onChange={handleSelectChange}
    />
  );
});
