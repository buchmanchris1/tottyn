export type StatisticTab = "overview" | "acquisition" | "outreach";

export const weekDays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export const acquisitionData = [240, 220, 310, 270, 330, 260, 285];

export const outreachData = [210, 185, 270, 225, 290, 220, 250];

export const getStatisticsSeries = (tab: StatisticTab) => {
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
