/**
 * useDashboardData.js
 * Central state hook for the dashboard.
 * Manages: app data, predictions, all four filters, and all derived/computed values.
 */

import { useState, useCallback, useMemo, useEffect } from "react";
import { mean } from "../utils/dataUtils";
import { readRowsFromFile } from "../utils/fileReader";
import { buildAppData, buildPredictionData } from "../utils/schemaBuilders";

export function useDashboardData() {
  const [app, setApp] = useState(null);
  const [predictions, setPredictions] = useState(null);
  const [status, setStatus] = useState({ msg: "No file loaded yet.", warn: false });

  const [studentFilter, setStudentFilter] = useState("ALL");
  const [instructorFilter, setInstructorFilter] = useState("ALL");
  const [moduleFilter, setModuleFilter] = useState("ALL");
  const [metricFilter, setMetricFilter] = useState("avg_raw_score");

  // Reset filters when a new scores file is loaded
  useEffect(() => {
    if (app) {
      setStudentFilter("ALL");
      setInstructorFilter("ALL");
      setModuleFilter("ALL");
    }
  }, [app]);

  /* ── File handlers ────────────────────────────────────────────────────── */
  const handleScoresFile = useCallback(async (file) => {
    try {
      setStatus({ msg: `Loading ${file.name}…`, warn: false });
      const rows = await readRowsFromFile(file);
      if (!rows.length) {
        setStatus({ msg: "The selected file is empty.", warn: true });
        return;
      }
      const built = buildAppData(rows);
      setApp(built);
      const modeLabel =
        built.schema === "gradesheet_item" ? "GradesheetItem schema" : "Old LM schema";
      setStatus({
        msg: `Loaded ${file.name} · ${modeLabel} · ${built.lesson_df.length} lessons · ${built.objective_rows.length} scored objectives`,
        warn: false,
      });
    } catch (err) {
      console.error(err);
      const msg = err.message || "Could not read the file.";
      setStatus({ msg, warn: true });
      alert(msg + " Open the browser console for more detail.");
    }
  }, []);

  const handlePredictionFile = useCallback(async (file) => {
    try {
      const rows = await readRowsFromFile(file);
      if (!rows.length) {
        setStatus({ msg: "Prediction file is empty.", warn: true });
        return;
      }
      const built = buildPredictionData(rows);
      setPredictions(built);
      setStatus({
        msg: `Loaded prediction file ${file.name} · ${built.rows.length} prediction rows`,
        warn: false,
      });
    } catch (err) {
      console.error(err);
      const msg = err.message || "Could not read prediction file.";
      setStatus({ msg, warn: true });
      alert(msg);
    }
  }, []);

  /* ── Filtered lessons + objectives ───────────────────────────────────── */
  const { lessons, objectiveRows } = useMemo(() => {
    if (!app) return { lessons: [], objectiveRows: [] };
    const lessons = app.lesson_df.filter(
      (r) =>
        (studentFilter === "ALL" || r.student_name === studentFilter) &&
        (instructorFilter === "ALL" || r.instructor_name === instructorFilter) &&
        (moduleFilter === "ALL" || r.module === moduleFilter)
    );
    const objectiveRows = app.objective_rows.filter(
      (r) =>
        (studentFilter === "ALL" || r.student_name === studentFilter) &&
        (instructorFilter === "ALL" || r.instructor_name === instructorFilter) &&
        (moduleFilter === "ALL" || r.module === moduleFilter)
    );
    return { lessons, objectiveRows };
  }, [app, studentFilter, instructorFilter, moduleFilter]);

  /* ── KPIs ────────────────────────────────────────────────────────────── */
  const kpis = useMemo(() => {
    if (!app) return {};
    const students = new Set(lessons.map((d) => d.STUDENT_ID).filter(Boolean)).size;
    const lessonScores = lessons.map((d) => d.emp_eval_score).filter((v) => v !== null);
    const lowLessons = lessonScores.filter((v) => v < app.lessonThreshold).length;
    const lowObjectives = objectiveRows.filter((r) => r.low_objective_flag).length;
    return {
      students,
      lessonCount: lessons.length,
      avg: lessonScores.length ? mean(lessonScores).toFixed(2) : "—",
      lowLesson: lessonScores.length
        ? ((lowLessons / lessonScores.length) * 100).toFixed(1) + "%"
        : "—",
      lowObjective: objectiveRows.length
        ? ((lowObjectives / objectiveRows.length) * 100).toFixed(1) + "%"
        : "—",
    };
  }, [app, lessons, objectiveRows]);

  /* ── Prediction KPIs ─────────────────────────────────────────────────── */
  const predKpis = useMemo(() => {
    if (!predictions || !predictions.rows.length) {
      return {
        bwc: "—",
        fighter: "—",
        bwcNote: predictions ? "No matching record" : "Upload prediction file",
        fighterNote: predictions ? "No matching record" : "Upload prediction file",
      };
    }
    if (studentFilter !== "ALL") {
      const row = predictions.byStudent[studentFilter] || null;
      if (!row)
        return {
          bwc: "—",
          fighter: "—",
          bwcNote: `No prediction for ${studentFilter}`,
          fighterNote: `No prediction for ${studentFilter}`,
        };
      return {
        bwc: `${(row.prob_bwc * 100).toFixed(1)}%`,
        fighter: `${(row.prob_fighter * 100).toFixed(1)}%`,
        bwcNote: `Selected student · ${studentFilter}`,
        fighterNote: `Selected student · ${studentFilter}`,
      };
    }
    const visibleStudents = [...new Set(lessons.map((r) => r.student_name).filter(Boolean))];
    const matched = visibleStudents
      .map((name) => predictions.byStudent[name])
      .filter(Boolean);
    if (!matched.length)
      return {
        bwc: "—",
        fighter: "—",
        bwcNote: "No matching predictions in current view",
        fighterNote: "No matching predictions in current view",
      };
    const avgBwc = matched.reduce((a, r) => a + r.prob_bwc, 0) / matched.length;
    const avgFighter = matched.reduce((a, r) => a + r.prob_fighter, 0) / matched.length;
    return {
      bwc: `${(avgBwc * 100).toFixed(1)}%`,
      fighter: `${(avgFighter * 100).toFixed(1)}%`,
      bwcNote: "Average across visible students",
      fighterNote: "Average across visible students",
    };
  }, [predictions, studentFilter, lessons]);

  /* ── Class average series (all lessons, unfiltered) ──────────────────── */
  const classAvgSeries = useMemo(() => {
    if (!app) return { x: [], y: [] };
    const grouped = {};
    app.lesson_df.forEach((r) => {
      if (r.lesson_start && r.emp_eval_score !== null) {
        if (!grouped[r.lesson_start]) grouped[r.lesson_start] = [];
        grouped[r.lesson_start].push(r.emp_eval_score);
      }
    });
    const dates = Object.keys(grouped).sort();
    return { x: dates, y: dates.map((d) => mean(grouped[d])) };
  }, [app]);

  return {
    // raw state
    app,
    predictions,
    status,
    // filters
    studentFilter, setStudentFilter,
    instructorFilter, setInstructorFilter,
    moduleFilter, setModuleFilter,
    metricFilter, setMetricFilter,
    // derived
    lessons,
    objectiveRows,
    kpis,
    predKpis,
    classAvgSeries,
    // handlers
    handleScoresFile,
    handlePredictionFile,
  };
}
