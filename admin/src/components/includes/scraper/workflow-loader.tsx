import WorkflowLoader from "@/components/common/workflow-loader";
import Image from "next/image";

const steps = [
  "/images/scraping-step-01.svg",
  "/images/scraping-step-02.svg",
  "/images/scraping-step-03.svg",
  "/images/scraping-step-04.svg",
];

const nodes = steps.map((src) => (
  <Image
    key={src}
    src={src}
    alt=""
    width={32}
    height={32}
    className="size-6 object-contain sm:size-8"
  />
));

export default function ScrapingWorkflow({ running }: { running: boolean }) {
  return <WorkflowLoader running={running} nodes={nodes} />;
}
