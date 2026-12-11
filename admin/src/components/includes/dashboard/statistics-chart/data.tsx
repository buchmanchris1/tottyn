export type StatisticTab = "overview" | "acquisition" | "outreach";

export const weekDays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export const getStatisticsSeries = (tab: StatisticTab, acquisitionData: number[], outreachData: number[]) => {
  switch (tab) {
    case "acquisition":
      return [
        {
          name: "Leads acquired",
          data: acquisitionData,
        },
      ];
    case "outreach":
      return [
        {
          name: "Emails sent",
          data: outreachData,
        },
      ];
    case "overview":
    default:
      return [
        {
          name: "Leads acquired",
          data: acquisitionData,
        },
        {
          name: "Emails sent",
          data: outreachData,
        },
      ];
  }
};
