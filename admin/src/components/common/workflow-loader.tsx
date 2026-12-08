import type { ReactNode } from "react";
import styles from "./workflow-loader.module.css";

interface WorkflowLoaderProps {
  running: boolean;
  nodes: readonly ReactNode[];
}

export default function WorkflowLoader({
  running,
  nodes,
}: WorkflowLoaderProps) {
  return (
    <div className={styles.stage} data-running={running} aria-hidden="true">
      <div
        className={styles.network}
        style={{
          gridTemplateColumns: `repeat(${nodes.length}, minmax(0, 1fr))`,
        }}
      >
        <div
          className={styles.track}
          style={{
            insetInline: `${50 / nodes.length}%`,
            gridTemplateColumns: `repeat(${nodes.length - 1}, minmax(0, 1fr))`,
          }}
        >
          {nodes.slice(1).map((_, index) => (
            <span key={index} />
          ))}
        </div>
        {nodes.map((node, index) => (
          <div key={index} className={styles.node}>
            <div className={styles.tile}>
              {node}
              <span className={styles.light} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
