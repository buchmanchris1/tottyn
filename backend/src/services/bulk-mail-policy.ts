// Ordinary SMTP access and successful self-tests do not authorize bulk delivery.
// Keep the API and worker on the same hold until an approved service is integrated.
export const bulkMailPolicy: { deliveryHold: string | null } = {
  deliveryHold: "Bulk delivery is paused until a sending service is approved. Zoho Mail does not allow bulk or automated email.",
};
