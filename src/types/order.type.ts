import { Address } from "@/prisma/generated/prisma/client";
import {
  ProductState,
  VariantSectionType,
  VariantValueObjType,
} from "./product.type";
import { userdata } from "./user.type";

export type OrderInfoParamTyType =
  | "all"
  | "shipping"
  | "shippingbyid"
  | "ordermanagement";

export enum Allstatus {
  incart = "Incart",
  unpaid = "Unpaid",
  paid = "Paid",
  prepareing = "Preparing",
  shipped = "Shipped",
  arrived = "Arrived",
  abandoned = "Abandoned",
}

export enum ShippingTypeEnum {
  economy = "Economy",
  standard = "Normal",
  express = "Express",
  sameday = "SameDay",
  pickup = "Pickup",
}

export interface Productorderdetailtype {
  variant_id: number;
  value: string;
  [key: string]: string | number | VariantValueObjType | undefined;
}

//Order Detail type
export interface OrderSelectedVariantType {
  variantsection?: Array<{
    variantSection: Partial<VariantSectionType>;
    variants: Array<string | VariantValueObjType>;
  }>;
  variant?: Array<string | VariantValueObjType>;
}

export interface Productordertype {
  id: number;
  details?: Array<Productorderdetailtype>;
  user_id?: number;
  quantity: number;
  price: Orderpricetype;
  productId?: number;
  maxqty?: number;
  product?: ProductState;
  orderId?: string;
  status?: Allstatus;
  /**If any variant has section, returns OrderSelectedVariantType, otherwise Array<string | VariantValueObjType> */
  selectedvariant?:
    | Array<string | VariantValueObjType>
    | OrderSelectedVariantType;
}

export interface Orderpricetype {
  price: number;
  extra?: number;
  discount?: {
    percent?: number;
    newprice?: number;
  };
}

export interface totalpricetype {
  vat?: number;
  shipping?: number;
  extra?: number;
  subtotal: number;
  total: number;
  /** Exact server-quoted PayPal amount snapshotted when createPaypalOrder binds paypalOrderId. */
  paypalAmount?: {
    currency_code: string;
    value: string;
  };
}

export interface Ordertype {
  id?: string;
  buyer_id: string;
  Orderproduct: Array<Productordertype>;
  status: Allstatus;
  price: totalpricetype;
  estimate?: Date;
  shippingtype: ShippingTypeEnum;
  createdAt?: Date;
  updatdAt?: Date;
  shipping_id?: number;
  shipping?: Address;
  user: Partial<userdata>;
}

export type VariantOptionsType = {
  name: VariantValueObjType;
  price: number;
  /** True for COLOR variants, whose `val` is a CSS colour */
  isColor?: boolean;
};
export interface VariantPriceBreakdown {
  productName: string;
  variantOptions: Array<VariantOptionsType>;
  quantity?: number;
}
