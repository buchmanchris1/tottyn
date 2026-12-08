import MailboxQuotaCard from "@/components/common/mailbox-quota-card";
import MailCooldownCard from "./mail-cooldown-card";

export default function MailerStats() {
  return (
    <div className="grid grid-cols-1 gap-4 md:gap-6 lg:grid-cols-2">
      <MailboxQuotaCard sent={187} limit={500} />
      <MailCooldownCard progress={75.55} remainingSeconds={22} />
    </div>
  );
}
