import type { Metadata } from "next";

import ProfilePage from "@/views/profile-page";

export const metadata: Metadata = {
  title: "Profile | TOTTYN",
};

export default function Profile() {
  return <ProfilePage />;
}
