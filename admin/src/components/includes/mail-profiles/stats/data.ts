import { managementTabs, type MailProfileData } from "../management/data";

export function mailProfileStats(data: MailProfileData) {
  return managementTabs.map(({ id, label }, index) => ({
    label, count: data[id].length, imageSrc: `/images/mail-profiles-stat-0${id === "subjects" ? 5 : index + 1}.svg`,
  }));
}
