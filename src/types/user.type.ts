import { Role } from "@/prisma/generated/prisma/enums";
import { DeviceInfo } from "../lib/userlib";

/**To be used in for usesession status associate with next-auth */
export enum UserSessionStatusEnum {
  authenticated = "authenticated",
  loading = "loading",
  unauthenticated = "unauthenticated",
}

export interface Usersessiontype {
  sessionid: string;
  refresh_token_hash: string;
  userId: number;
  user: userdata;
  role: Role;
  createdAt: Date;
  expireAt?: Date;
  lastUsed?: Date;
  device: string;
  userAgent?: string;
  ipAddress?: string;
  revoked?: boolean;
  mfaVerified?: boolean;
  cexp?: number; //expiration in seconds
  /** Admin whose session still needs two-factor (ADMIN_MFA_REQUIRED=true). */
  adminMfaPending?: boolean;
}

export type confirmmodaltype = {
  open: boolean;
  confirm: boolean;
  closecon: string;
  index?: number | string;
  Warn?: string;
  type?:
    | "product"
    | "banner"
    | "promotion"
    | "promotioncancel"
    | "user"
    | "users"
    | "userinfo";
  /** User ids for type "users" (bulk delete). */
  ids?: number[];
  onDelete?: () => void;
  onAsyncDelete?: () => Promise<void>;
};

export interface userdata {
  id?: number;
  buyer_id?: string;
  oauthId?: string;
  email?: string;
  password?: string;
  confirmpassword?: string;
  firstname?: string;
  phonenumber?: string;
  lastname?: string;
  sessionid?: string;
  role?: Role;
  agreement?: boolean;
  cid?: string;
  /** Two-factor code (authenticator app or recovery code) at login */
  otp?: string;
  recapcha: string | null;
}

export interface NotificationType {
  id?: number;
  type: string;
  content: string;
  link?: string;
  userid?: string;
  createdAt?: string;
  checked: boolean;
}

export interface UserState {
  id?: number;
  lastname?: string;
  password?: string;
  confirmpassword?: string;
  newpassword?: string;
  phonenumber?: string;
  role?: Role;
  firstname: string;
  email: string;
  createdAt?: Date;
  updatedAt?: Date;
}
export interface Userdatastate {
  firstname?: string;
  lastname?: string;
  email?: string;
  role?: Role;
  oldpassword?: string;
  newpassword?: string;
}

export interface JwtType {
  name: string;
  email: string;
  sessionid: string;
  picture?: string;
  image?: string;
  id: number;
  sub: number;
  role: Role;
  iat: number;
  exp: number;
  cexp: number;
  jti: string;
  isExpired?: boolean;
  deviceInfo?: DeviceInfo;
  /** Set on sign-in when the login passed two-factor */
  mfaVerified?: boolean;
}
