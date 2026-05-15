import { useRef, useEffect } from "react";
import Plotly from "plotly.js-dist-min";
import styles from "./PlotChart.module.css";

/**
 * PlotChart
 * Thin wrapper around window.Plotly.newPlot.
 * Re-renders the chart whenever `data` or `layout` changes.
 */
export default function PlotChart({ data, layout, tall = false }) {
  const ref = useRef(null);

  useEffect(() => {
    if (!ref.current || !data.length) return;

    const mergedLayout = {
      margin: { l: 50, r: 20, t: 10, b: 40 },
      ...layout,
    };

    Plotly.newPlot(ref.current, data, mergedLayout, {
      responsive: true,
      displayModeBar: false,
    });
  }, [data, layout]);

  return (
    <div
      ref={ref}
      className={`${styles.plot}${tall ? ` ${styles.tall}` : ""}`}
    />
  );
}
