"use client";

import { Button } from "@/components/ui/button";
import ComponentCard from "@/components/common/component-card";
import { useProfile } from "@/context/profile-context";
import { IoPencil as PencilIcon } from "react-icons/io5";
import { useState } from "react";
import EditPersonalInfoDialog from "./edit-dialog";
import InfoField from "./info-field";
import ProfileAvatar from "./profile-avatar";

export default function PersonalInformationSection() {
  const { profile: profileData, setProfile: setProfileData } = useProfile();
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  return (
    <>
      <ComponentCard
        title="Personal Information"
        variant="seamless"
        action={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setIsDialogOpen(true)}
            className="h-9 gap-2 px-3.5"
          >
            <PencilIcon size={21} className="size-4.5" />
            <span>Edit</span>
          </Button>
        }
      >
        <div className="flex items-center gap-4 sm:gap-6">
          <ProfileAvatar
            firstName={profileData.firstName}
            lastName={profileData.lastName}
            variant="profile"
          />

          <div className="flex flex-col gap-1">
            <h3 className="text-base font-semibold text-gray-800 sm:text-lg dark:text-white/90">
              {profileData.firstName} {profileData.lastName}
            </h3>
            <p className="text-xs text-gray-500 sm:text-sm dark:text-gray-400">
              {profileData.username}
            </p>
          </div>
        </div>

        {/* Profile details */}
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          <InfoField label="First Name" value={profileData.firstName} />
          <InfoField label="Last Name" value={profileData.lastName} />
          <InfoField label="Username" value={profileData.username} />
          <InfoField label="Email address" value={profileData.email} />
          <InfoField label="Role" value={profileData.role} />
        </div>
      </ComponentCard>

      {/* Edit Personal Information Dialog */}
      <EditPersonalInfoDialog
        isOpen={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        initialData={profileData}
        onSave={setProfileData}
      />
    </>
  );
}
