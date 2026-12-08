"use client";

import { signedOutEvent } from "@/utils/auth-client";
import type { PersonalInfo } from "@/components/includes/profile/personal-information/types";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

const ProfileContext = createContext<{
  profile: PersonalInfo;
  setProfile: (profile: PersonalInfo) => void;
} | null>(null);

export default function ProfileProvider({ children, initialProfile, expiresInMs }: {
  children: ReactNode;
  initialProfile: PersonalInfo;
  expiresInMs: number;
}) {
  const [profile, setProfile] = useState(initialProfile);

  useEffect(() => {
    const expiry = Date.now() + expiresInMs;
    const check = (event?: PageTransitionEvent) => {
      if (Date.now() >= expiry) window.location.replace("/login");
      else if (event?.persisted) window.location.reload();
    };
    const onFocus = () => check();
    const onStorage = (event: StorageEvent) => {
      if (event.key === signedOutEvent) window.location.replace("/login");
    };
    window.addEventListener("storage", onStorage);
    const timer = window.setTimeout(check, Math.max(0, expiry - Date.now()));
    window.addEventListener("pageshow", check);
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("pageshow", check);
      window.removeEventListener("focus", onFocus);
    };
  }, [expiresInMs]);

  return (
    <ProfileContext.Provider value={{ profile, setProfile }}>
      {children}
    </ProfileContext.Provider>
  );
}

export function useProfile() {
  const context = useContext(ProfileContext);
  if (!context) throw new Error("useProfile must be used within ProfileProvider");
  return context;
}
