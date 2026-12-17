"use client";

import { Button } from "@/components/ui/button";
import ComponentCard from "@/components/common/component-card";
import { useState } from "react";
import ChangePasswordModal from "./change-password-modal";
import SecurityItem from "./security-item";
import type { SecurityProps } from "./types";

export default function SecuritySection({
  className,
}: SecurityProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);

  return (
    <>
      <ComponentCard title="Security" variant="seamless" className={className}>
        <SecurityItem
          title="Change Password"
          description={"Update your account password."}
          action={
            <Button
              type="button"
              variant="black"
              onClick={() => setIsModalOpen(true)}
            >
              Change Password
            </Button>
          }
        />
      </ComponentCard>

      <ChangePasswordModal
        isOpen={isModalOpen}
        onOpenChange={setIsModalOpen}
      />
    </>
  );
}
