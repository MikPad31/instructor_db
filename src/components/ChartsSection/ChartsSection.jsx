import { useMemo } from "react";
import PlotChart from "../PlotChart/PlotChart";
import { mean } from "../../utils/dataUtils";

export default function ChartsSection({
  app,
  lessons,
  objectiveRows,
  classAvgSeries,
  studentFilter,
  metricFilter,
  selectedStudentModuleScores,
  historicalModuleAverages,
}) {
  /* ── Trend chart ──────────────────────────────────────────────────────── */
  const trendData = useMemo(() => {
    const filtered = lessons
      .filter((r) => r.lesson_start && r.emp_eval_score !== null)
      .sort((a, b) => a.lesson_start.localeCompare(b.lesson_start));
    const selectedName = studentFilter !== "ALL" ? studentFilter : "Filtered view";
    return [
      {
        x: classAvgSeries.x,
        y: classAvgSeries.y,
        mode: "lines",
        name: "Class average",
        line: { width: 3, dash: "dot" },
      },
      {
        x: filtered.map((r) => r.lesson_start),
        y: filtered.map((r) => r.emp_eval_score),
        mode: "lines+markers",
        name: selectedName,
        text: filtered.map((r) => `${r.student_name || ""} · Lesson ${r.lesson_number || ""}`),
        hovertemplate: "%{text}<br>%{x}<br>Score: %{y:.2f}<extra></extra>",
      },
    ];
  }, [lessons, classAvgSeries, studentFilter]);

  const trendLayout = useMemo(
    () => ({
      xaxis: { title: "Lesson date" },
      yaxis: { title: app.lessonScoreLabel },
      legend: { orientation: "h" },
    }),
    [app.lessonScoreLabel]
  );

  const trendNote =
    app.schema === "gradesheet_item"
      ? "For the new Dataverse schema, lesson score is derived as the average objective score per lesson."
      : "Filtered lessons over time, with class average overlaid for context.";

  /* ── Distribution chart ───────────────────────────────────────────────── */
  const distData = useMemo(() => {
    const vals = lessons.map((r) => r.emp_eval_score).filter((v) => v !== null);
    return [
      {
        x: vals,
        type: "histogram",
        nbinsx: 12,
        hovertemplate: "Count: %{y}<br>Score bin: %{x}<extra></extra>",
      },
    ];
  }, [lessons]);

  const distLayout = useMemo(
    () => ({
      xaxis: { title: app.lessonScoreLabel },
      yaxis: { title: "Lesson count" },
    }),
    [app.lessonScoreLabel]
  );

  /* ── Student bar ──────────────────────────────────────────────────────── */
  const studentBarData = useMemo(() => {
    const grouped = {};
    lessons.forEach((r) => {
      if (r.student_name && r.emp_eval_score !== null) {
        if (!grouped[r.student_name]) grouped[r.student_name] = [];
        grouped[r.student_name].push(r.emp_eval_score);
      }
    });
    const rows = Object.keys(grouped)
      .map((name) => ({ name, avg: mean(grouped[name]), count: grouped[name].length }))
      .sort((a, b) => a.avg - b.avg);
    return [
      {
        x: rows.map((r) => r.avg),
        y: rows.map((r) => r.name),
        type: "bar",
        orientation: "h",
        text: rows.map((r) => `${r.count} lessons`),
        hovertemplate: "%{y}<br>Avg score: %{x:.2f}<br>%{text}<extra></extra>",
      },
    ];
  }, [lessons]);

  const studentBarLayout = useMemo(
    () => ({
      margin: { l: 90, r: 20, t: 10, b: 40 },
      xaxis: { title: app.lessonScoreLabel },
      yaxis: { automargin: true },
    }),
    [app.lessonScoreLabel]
  );

  /* ── Objective bar ────────────────────────────────────────────────────── */
  const objectiveBarData = useMemo(() => {
    const grouped = {};
    objectiveRows.forEach((r) => {
      const key = r.objective_description || "(Blank objective)";
      if (!grouped[key]) grouped[key] = [];
      grouped[key].push(r);
    });
    const rows = Object.keys(grouped)
      .map((name) => {
        const arr = grouped[name];
        return {
          name,
          attempts: arr.length,
          avg_score: mean(arr.map((r) => r.raw_score)),
          low_rate: arr.filter((r) => r.low_objective_flag).length / arr.length,
        };
      })
      .filter((r) => r.attempts >= 2);

    if (metricFilter === "objective_low_rate") {
      rows.sort((a, b) => b.low_rate - a.low_rate);
      const top = rows.slice(0, 12);
      return [
        {
          x: top.map((r) => r.low_rate * 100),
          y: top.map((r) => r.name),
          type: "bar",
          orientation: "h",
          text: top.map((r) => `${r.attempts} attempts`),
          hovertemplate: "%{y}<br>Low-score rate: %{x:.1f}%<br>%{text}<extra></extra>",
        },
      ];
    }

    rows.sort((a, b) => a.avg_score - b.avg_score);
    const top = rows.slice(0, 12);
    return [
      {
        x: top.map((r) => r.avg_score),
        y: top.map((r) => r.name),
        type: "bar",
        orientation: "h",
        text: top.map((r) => `${r.attempts} attempts`),
        hovertemplate: "%{y}<br>Avg raw score: %{x:.2f}<br>%{text}<extra></extra>",
      },
    ];
  }, [objectiveRows, metricFilter]);

  const objectiveBarLayout = useMemo(
    () => ({
      margin: { l: 220, r: 20, t: 10, b: 40 },
      xaxis: {
        title:
          metricFilter === "objective_low_rate" ? "Low-score rate (%)" : "Average raw score",
      },
      yaxis: { automargin: true, autorange: "reversed" },
    }),
    [metricFilter]
  );

  /* ── Historical comparison chart ────────────────────────────────────── */
  const comparisonData = useMemo(() => {
    const modules =
      historicalModuleAverages?.map((r) => r.module) ||
      selectedStudentModuleScores?.map((r) => r.module) ||
      [];

    if (!modules.length) return [];

    const data = [];
    if (historicalModuleAverages) {
      data.push({
        x: modules,
        y: historicalModuleAverages.map((r) => r.avg),
        mode: "lines+markers",
        name: "Historic fighter grades",
        connectgaps: true,
        line: { width: 3, dash: "dot" },
      });
    }

    if (selectedStudentModuleScores) {
      const label = studentFilter !== "ALL" ? studentFilter : "Batch average";
      data.push({
        x: modules,
        y: selectedStudentModuleScores.map((r) => r.score),
        mode: "lines+markers",
        name: label,
        connectgaps: true,
      });
    }

    return data;
  }, [historicalModuleAverages, selectedStudentModuleScores, studentFilter]);

  const comparisonLayout = useMemo(
    () => ({
      xaxis: { title: "Module", tickangle: -35 },
      yaxis: { title: "Score" },
      legend: { orientation: "h" },
      margin: { l: 50, r: 20, t: 10, b: 80 },
    }),
    []
  );

  const comparisonNote =
    studentFilter === "ALL"
      ? "Select a student to compare against historical pass averages."
      : "Selected student vs historical pass averages (AWC_stream_binary = 1).";

  return (
    <>
      {/* Row 1: Trend + Distribution */}
      <div className="grid2">
        <div className="card">
          <h2>Score trend over time</h2>
          <PlotChart data={trendData} layout={trendLayout} />
          <p className="small">{trendNote}</p>
        </div>
        <div className="card">
          <h2>Lesson score distribution</h2>
          <PlotChart data={distData} layout={distLayout} />
          <p className="small">
            Useful for spotting clustering, spread, and whether weaker lessons are isolated or
            systemic.
          </p>
        </div>
      </div>

      {/* Row 2: Student bar + Objective bar */}
      <div className="grid2">
        <div className="card">
          <h2>Student comparison</h2>
          <PlotChart data={studentBarData} layout={studentBarLayout} tall />
          <p className="small">
            Average lesson score by student in the current filter context.
          </p>
        </div>
        <div className="card">
          <h2>Weakest objectives</h2>
          <PlotChart data={objectiveBarData} layout={objectiveBarLayout} tall />
          <p className="small">
            Objectives with the lowest average raw score or highest low-score frequency.
          </p>
        </div>
      </div>

      <div className="card">
        <h2>Compared against historic fighter grades</h2>
        <PlotChart data={comparisonData} layout={comparisonLayout} tall />
        <p className="small">{comparisonNote}</p>
      </div>
    </>
  );
}
