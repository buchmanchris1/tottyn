"use client";

import { Button } from "@/components/ui/button";
import ComponentCard from "@/components/common/component-card";
import { IoPencil as PencilIcon } from "react-icons/io5";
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
              variant="outline"
              onClick={() => setIsModalOpen(true)}
              className="gap-2"
            >
              <PencilIcon size={21} className="size-5" />
              <span>Change Password</span>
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
