"use client";

import { useEffect } from "react";
import toast, { Toaster } from "react-hot-toast";
import { authSuccessKey } from "@/utils/auth-client";
import {
  IoCheckmarkCircle,
  IoCloseCircle,
  IoInformationCircle,
} from "react-icons/io5";

export default function AdminToaster() {
  useEffect(() => {
    let action: string | null;
    try {
      action = sessionStorage.getItem(authSuccessKey);
      sessionStorage.removeItem(authSuccessKey);
    } catch {
      return;
    }

    if (action === "login" && window.location.pathname === "/") {
      toast.success("Logged in successfully.");
    } else if (action === "logout" && window.location.pathname === "/login") {
      toast.success("Logged out successfully.");
    }
  }, []);

  return (
    <Toaster
      position="top-center"
      toastOptions={{
        className:
          "rounded-xl! border border-gray-200 bg-white! text-sm font-medium text-gray-800! shadow-theme-md! dark:border-gray-800 dark:bg-gray-900! dark:text-gray-100!",
        icon: (
          <IoInformationCircle className="size-5 shrink-0 text-brand-500" />
        ),
        success: {
          icon: (
            <IoCheckmarkCircle className="size-5 shrink-0 text-green-600 dark:text-green-400" />
          ),
        },
        error: {
          icon: (
            <IoCloseCircle className="size-5 shrink-0 text-red-600 dark:text-red-400" />
          ),
        },
      }}
    />
  );
}
