"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { escapeHtml, handleEmail } from "@/src/lib/email";
import { consumeRateLimit, getClientIp } from "@/src/lib/rateLimit";
import { verifyTurnstile } from "@/src/lib/turnstile";

export interface contacttype {
  orderid?: string;
  fullname: string;
  email: string;
  subject: string;
  message: string;
  captcha?: string | null;
  [key: string]: string | null | undefined;
}

const inquirySchema = z.object({
  orderid: z.string().trim().max(64).optional(),
  fullname: z.string().trim().min(1, "Full name is required").max(100),
  email: z.email("Invalid email address"),
  subject: z.string().trim().min(1, "Subject is required").max(150),
  message: z.string().trim().min(1, "Message is required").max(3000),
  captcha: z.string().nullable().optional(),
});

export const SendInquiry = async (data: contacttype) => {
  const parsed = inquirySchema.safeParse(data);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Invalid inquiry details",
    };
  }

  const hdrs = await headers().catch(() => null);
  const rl = await consumeRateLimit("contact", getClientIp(hdrs), {
    maxAttempts: 5,
    windowMinutes: 15,
  });
  if (!rl.allowed) {
    return {
      success: false,
      message: `Too many inquiries. Please try again in ${rl.retryAfterMinutes ?? 15} minute(s).`,
    };
  }

  const captcha = await verifyTurnstile(parsed.data.captcha);
  if (!captcha.success) {
    return {
      success: false,
      message: "Captcha verification failed, please try again",
    };
  }

  const { fullname, email, subject, message, orderid } = parsed.data;

  // Public action: everything below is user input, so strip header-breaking
  // characters and escape it before it goes into the admin email.
  const oneLine = (v?: string) => (v ?? "").replace(/[\r\n<>"]/g, " ").trim();
  const sendemail = await handleEmail({
    to: process.env.EMAIL as string,
    replyTo: email,
    subject: `${oneLine(subject)} ${
      orderid ? `with order id #${oneLine(orderid)}` : ""
    }`.trim(),
    html: `<h3>From ${escapeHtml(fullname)} (${escapeHtml(email)})</h3><p>${escapeHtml(message)}</p>`,
  });
  if (sendemail.success) {
    return { success: true, message: "Inquiry has sent" };
  } else {
    return { success: false, message: "Failed to send inquiry" };
  }
};
