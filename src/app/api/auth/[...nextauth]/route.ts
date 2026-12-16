/* eslint-disable @typescript-eslint/no-explicit-any */
import NextAuth from "next-auth/next";
import GoogleProvider from "next-auth/providers/google";
import DiscordProvider from "next-auth/providers/discord";
import CredentialProvider from "next-auth/providers/credentials";
import {
  createUniqueSessionId,
  createUserSession,
  extractDeviceInfo,
  generateExpiration,
  generateExpirationDate,
  getOAuthInfo,
  handleCheckandRegisterUser,
  hashToken,
  userlogin,
} from "@/src/lib/userlib";
import { NextAuthOptions } from "next-auth";
import { generateRandomPassword } from "@/src/lib/utilities";
import Prisma from "@/src/lib/prisma";
import { JwtType, userdata } from "@/src/types/user.type";
import { NextRequest } from "next/server";
import { isAdminMfaRequired } from "@/src/lib/mfa";

/**Authentication Features
 * [✓] Credentail / Oauth (Discord , Google)
 * [✓] Email will be save for Oauth with unique OauthId (Oauth)
 * [✓] Register user will be validate data before save (Crendtial)
 * [✓] Session will manage using DB with expiration flag cexp for Client
 * [✓] Session expire in 7 days with access token expired in 15min
 * [✓] Forget password with verification of email address
 * [✓] Login attempt lockdown (Prevent Brute Force)
 *     - Max 5 failed attempts before 15-minute lockout
 *     - Tracks attempts within 30-minute window
 *     - Automatic unlock after lockout period
 */

export const authOptions: NextAuthOptions = {
  secret: process.env.NEXTAUTH_SECRET,

  pages: {
    signIn: "/account",
    error: "/account",
  },
  session: {
    strategy: "jwt",
    maxAge: 60 * 60 * 24 * 7, // 7 days expiration
  },

  providers: [
    GoogleProvider({
      clientId: process.env.GMAIL_CLIENTID as string,
      clientSecret: process.env.GMAIL_CLIENTSECRET as string,
    }),
    DiscordProvider({
      clientId: process.env.DISCORD_CLIENTID as string,
      clientSecret: process.env.DISCORD_CLIENTSECRET as string,
    }),

    CredentialProvider({
      id: "credentials",
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: {
          label: "Password",
          type: "password",
        },
        otp: { label: "Two-factor code", type: "text" },
      },
      async authorize(credentials, req): Promise<any> {
        if (!credentials?.email || !credentials?.password) {
          return null;
        }

        const login = await userlogin(credentials as userdata);
        if (login.code) {
          // Shown to the login page as `error`, so it can ask for the code.
          throw new Error(login.code);
        }
        if (!login.success || !login.data) {
          return null;
        }

        return {
          id: login.data.userId,
          role: login.data.role,
          mfaVerified: login.data.mfaVerified ?? false,
          deviceInfo: extractDeviceInfo(req as unknown as NextRequest),
        };
      },
    }),
  ],

  //Event
  events: {
    async signOut({ token }) {
      // This runs when user signs out
      const userToken = token as unknown as JwtType;

      if (userToken?.sessionid) {
        try {
          // Delete the session from database
          const isSession = await Prisma.usersession.findUnique({
            where: { refresh_token_hash: hashToken(userToken.sessionid) },
          });
          if (isSession) {
            await Prisma.usersession.delete({
              where: {
                refresh_token_hash: hashToken(userToken.sessionid),
              },
            });
          }
          console.log("Session deleted on signout:", userToken.sessionid);
        } catch (error) {
          console.log("Error deleting session on signout:", error);
        }
      }
    },
  },

  //Callback
  callbacks: {
    async signIn({ user, account, profile }): Promise<boolean | string> {
      // Handle OAuth authentication (Google, Discord)
      if (account?.provider !== "credentials" && user.email && user.name) {
        const oauthProfile = profile as
          | { email_verified?: boolean; verified?: boolean }
          | undefined;
        const emailVerified =
          account?.provider === "google"
            ? oauthProfile?.email_verified === true
            : account?.provider === "discord"
              ? oauthProfile?.verified === true
              : false;

        if (!emailVerified) {
          return "/account?error=OAuthEmailNotVerified";
        }

        const normalizedEmail = user.email.trim().toLowerCase();

        // Admins must sign in with password + two-factor code. Without this,
        // anyone who gets into the admin's Google or Discord account would
        // get full admin access.
        const existing = await Prisma.user.findUnique({
          where: { email: normalizedEmail },
          select: { role: true, oauthId: true, type: true },
        });
        if (existing?.role === "ADMIN") {
          return "/account?error=AdminPasswordLogin";
        }
        // Never silently link an OAuth sign-in onto a credentials-only account
        // or an account registered with a different OAuth provider.
        if (
          existing &&
          (!existing.oauthId ||
            (existing.type && existing.type !== account?.provider))
        ) {
          return "/account?error=OAuthAccountNotLinked";
        }

        const result = await handleCheckandRegisterUser({
          data: {
            firstname: user.name,
            email: normalizedEmail,
            password: generateRandomPassword(),
            type: account?.provider,
            oauthId: user.id,
          },
        });

        if (!result.success) {
          console.error("Failed to register OAuth user:", normalizedEmail);
          return false;
        }
      }

      return true;
    },

    async jwt({ token, user, account, trigger }): Promise<any> {
      // Initial sign in
      if (trigger === "signIn" && user) {
        const sessionData = user as unknown as JwtType;

        // Handle OAuth providers
        if (account?.provider && account.provider !== "credentials") {
          // For OAuth, device info is not available in this callback
          const oauthUser = await getOAuthInfo(
            user.id,
            user.email as string,
            null,
          );

          if (!oauthUser?.sessionid) {
            console.log("Failed to create OAuth session for:", user.email);
            return { ...token, isExpired: true };
          }

          return {
            ...token,
            sessionid: oauthUser.sessionid,
            id: oauthUser.id,
            role: oauthUser.role,
            email: user.email,
            name: user.name,
            cexp: generateExpiration(15, "minutes"),
          };
        }

        // Handle credentials provider
        const createdSession = await createUserSession(
          sessionData.id,
          sessionData.deviceInfo ?? {
            device: "unkown",
            userAgent: "unknown",
            ipAddress: "unkown",
          },
          { mfaVerified: sessionData.mfaVerified === true },
        );

        return {
          ...token,
          sessionid: createdSession,
          id: sessionData.id || Number(user.id),
          role: sessionData.role,
          mfaVerified: sessionData.mfaVerified === true,
          cexp: generateExpiration(15, "minutes"), //access token exp
        };
      }

      // Subsequent requests - verify session is still valid
      const userToken = token as unknown as JwtType;
      if (!userToken) {
        return { ...token, isExpired: true };
      }

      // Explicit update() call from useCheckSession — full session rotation
      if (trigger === "update") {
        try {
          const dbSession = await Prisma.usersession.findUnique({
            where: { refresh_token_hash: hashToken(userToken.sessionid) },
            select: {
              expireAt: true,
              sessionid: true,
              revoked: true,
              refresh_token_hash: true,
              mfaVerified: true,
            },
          });

          if (
            !dbSession ||
            dbSession.revoked ||
            dbSession.expireAt <= new Date()
          ) {
            return { ...token, isExpired: true };
          }

          // Rotate session ID on explicit renewal for security
          const newSessionId = await createUniqueSessionId();
          await Prisma.usersession.update({
            where: { refresh_token_hash: hashToken(userToken.sessionid) },
            data: {
              refresh_token_hash: hashToken(newSessionId),
              lastUsed: new Date(),
              expireAt: generateExpirationDate(7, "days"),
            },
          });
          return {
            ...token,
            sessionid: newSessionId,
            // Picks up 2FA turned on during this session (see enableMfa).
            mfaVerified: dbSession.mfaVerified,
            cexp: generateExpiration(15, "minutes"),
          };
        } catch (error) {
          console.log("Token rotation error:", error);
          return { ...token, isExpired: true };
        }
      }

      // Auto-check on normal requests: refresh cexp if expired/expiring WITHOUT rotating sessionid.
      // This avoids a race condition where a concurrent update() call would look up the old
      // sessionid after it had already been rotated by this path, producing isExpired: true.
      const cexpNeedsRefresh =
        userToken.cexp && userToken.cexp * 1000 <= Date.now() + 3 * 60 * 1000;

      if (cexpNeedsRefresh) {
        try {
          const dbSession = await Prisma.usersession.findUnique({
            where: { refresh_token_hash: hashToken(userToken.sessionid) },
            select: { expireAt: true, revoked: true, mfaVerified: true },
          });

          if (
            !dbSession ||
            dbSession.revoked ||
            dbSession.expireAt <= new Date()
          ) {
            return { ...token, isExpired: true };
          }

          // Extend sliding expiration but keep the same sessionid to prevent race conditions
          await Prisma.usersession.update({
            where: { refresh_token_hash: hashToken(userToken.sessionid) },
            data: {
              lastUsed: new Date(),
              expireAt: generateExpirationDate(7, "days"),
            },
          });
          return {
            ...token,
            mfaVerified: dbSession.mfaVerified,
            cexp: generateExpiration(15, "minutes"),
          };
        } catch (error) {
          console.log("Token auto-refresh error:", error);
          return { ...token, isExpired: true };
        }
      }

      return token;
    },
    async session({ session, token }): Promise<any> {
      const userToken = token as unknown as JwtType;

      if (userToken.isExpired || !userToken.id) {
        session.expires = "0";
        return session;
      }

      if (userToken.sessionid && userToken.id) {
        return {
          ...session,
          sessionid: userToken.sessionid,
          userId: userToken.id,
          role: userToken.role,
          cexp: userToken.cexp,
          // Admin APIs (notifications, socket token) refuse this session until
          // it passes two-factor; the client uses this to skip calling them.
          adminMfaPending:
            userToken.role === "ADMIN" &&
            isAdminMfaRequired() &&
            userToken.mfaVerified !== true,
          user: {
            ...session.user,
            id: userToken.id,
            role: userToken.role,
          },
        };
      }

      return session;
    },
  },
};
const handler = NextAuth(authOptions);

export { handler as GET, handler as POST };
