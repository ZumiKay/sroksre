"use client";
import { TextField } from "@mui/material";
import PrimaryButton from "../component/Button";
import { ChangeEvent, SubmitEvent, useRef, useState } from "react";
import type { TurnstileInstance } from "@marsidev/react-turnstile";
import { contacttype, SendInquiry } from "./action";
import { errorToast, successToast } from "../component/Loading";
import TurnstileContainer from "../component/TurnstileComponent";

export const ContactForm = ({
  email,
  fullname,
}: {
  email?: string;
  fullname?: string;
}) => {
  const turnstileRef = useRef<TurnstileInstance | undefined>(undefined);
  const [contactdata, setcontact] = useState<contacttype>({
    email: email ?? "",
    fullname: fullname ?? "",
    orderid: "",
    subject: "",
    message: "",
    captcha: null,
  });

  const [loading, setloading] = useState(false);
  const handleSubmit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!contactdata.captcha) {
      errorToast("Please complete the captcha verification");
      return;
    }

    setloading(true);
    try {
      const send = SendInquiry.bind(null, contactdata);
      const makereq = await send();
      turnstileRef.current?.reset();

      if (!makereq.success) {
        errorToast(makereq.message);
        setcontact((prev) => ({ ...prev, captcha: null }));
        return;
      }

      successToast(makereq.message);
      setcontact({
        orderid: "",
        fullname: fullname ?? "",
        email: email ?? "",
        subject: "",
        message: "",
        captcha: null,
      });
    } finally {
      setloading(false);
    }
  };

  const handleChange = (
    e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    const { value, name } = e.target;

    setcontact((prev) => ({ ...prev, [name]: value }));
  };
  return (
    <form onSubmit={handleSubmit} className="w-full h-fit grid gap-y-10">
      <h2 className="text-2xl font-bold w-full h-fit">Send an inquiry</h2>
      <p>
        Please include order id if it related to any order. (if you need to show
        us image please send us by email instead)
      </p>
      <p>Once Inquiry is sent we will get back to you through email.</p>
      <TextField
        type="text"
        placeholder="Order ID (optional)"
        label="Order Id"
        name="orderid"
        value={contactdata?.orderid ?? ""}
        onChange={handleChange}
      />
      <TextField
        type="text"
        placeholder="Fullname"
        label="Full name"
        name="fullname"
        onChange={handleChange}
        value={contactdata?.fullname ?? ""}
        required
      />
      <TextField
        type="email"
        placeholder="Email Address"
        label="Email"
        name="email"
        onChange={handleChange}
        value={contactdata?.email ?? ""}
        required
      />
      <TextField
        type="text"
        placeholder="Request Refund , Order Problem, Shipping Problem"
        label="Subject"
        name="subject"
        value={contactdata?.subject ?? ""}
        onChange={handleChange}
        required
      />

      <textarea
        placeholder="Message"
        value={contactdata?.message ?? ""}
        name="message"
        className="border-2 border-gray-400 min-h-25 p-1"
        onChange={handleChange}
        required
      />

      <div className="w-full flex justify-start">
        <TurnstileContainer
          ref={turnstileRef}
          setcaptchaValue={(value) =>
            setcontact((prev) => ({ ...prev, captcha: value }))
          }
        />
      </div>

      <PrimaryButton
        type="submit"
        status={loading ? "loading" : "authenticated"}
        text="Submit"
        disable={!contactdata || !contactdata.captcha}
        radius="10px"
      />
    </form>
  );
};
