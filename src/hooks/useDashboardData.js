/**
 * useDashboardData.js
 * Central state hook for the dashboard.
 * Manages: app data, predictions, all four filters, and all derived/computed values.
 */

import { useState, useCallback, useMemo, useEffect, useRef } from "react";
import { mean, toNumber } from "../utils/dataUtils";
import { readRowsFromFile, readRowsFromText } from "../utils/fileReader";
import { readRowsFromPowerTable } from "../utils/powerTableReader";
import { buildAppData } from "../utils/schemaBuilders";
import { buildPredictionsFromApp, MODEL_FEATURES } from "../utils/predictionInference";
import historicalCsv from "../data/train_160_200.csv?raw";

const MODULE_FEATURE_SET = new Set(MODEL_FEATURES);

function extractModuleLabelForPlot(lessonNumber, lessonDescription) {
  const combined = `${lessonNumber ?? ""} ${lessonDescription ?? ""}`.trim();
  if (!combined) return null;

  let upper = combined.toUpperCase();
  if (upper.includes("SGH 1") || upper.includes("SGH 2") || upper.includes("SGH 3"))
    return null;

  upper = upper.replace(/\([^)]*\)/g, " ");
  upper = upper.replace(/[+*^]/g, " ");
  upper = upper.replace(/\s+/g, " ").trim();

  if (/\bGHT\b/.test(upper)) return "GHT";
  if (/\bIFT\b/.test(upper)) return "IFT";

  const match = upper.match(/\b(GH|IF)\s*([0-9]{1,2})\b/);
  if (!match) return null;

  return `${match[1]} ${match[2]}`;
}

function buildStudentModuleScoresForPlot(app, studentName) {
  if (!app || !studentName) return null;

  const moduleScores = {};

  if (app.schema === "gradesheet_item") {
    const lessonMap = new Map();
    app.objective_rows.forEach((row) => {
      if (!row?.student_name || row.student_name !== studentName) return;
      const lessonKey =
        row.LESSON_DS_ID ||
        `${row.student_name || ""}|||${row.LESSON_NUMBER || row.lesson_number || ""}|||${
          row.lesson_start || ""
        }`;

      if (!lessonMap.has(lessonKey)) {
        lessonMap.set(lessonKey, {
          lessonNumber: row.LESSON_NUMBER ?? row.lesson_number,
          lessonDescription: row.lesson_description,
          scores: [],
        });
      }

      const score = Number.isFinite(row.raw_score) ? row.raw_score : null;
      if (score !== null) lessonMap.get(lessonKey).scores.push(score);
    });

    lessonMap.forEach((lesson) => {
      const lessonScore = mean(lesson.scores);
      if (lessonScore === null) return;
      const moduleLabel = extractModuleLabelForPlot(
        lesson.lessonNumber,
        lesson.lessonDescription
      );
      if (!moduleLabel || !MODULE_FEATURE_SET.has(moduleLabel)) return;
      const prev = moduleScores[moduleLabel];
      if (prev === undefined || lessonScore > prev) moduleScores[moduleLabel] = lessonScore;
    });
  } else {
    app.lesson_df.forEach((lesson) => {
      if (!lesson?.student_name || lesson.student_name !== studentName) return;
      const score = Number.isFinite(lesson.emp_eval_score) ? lesson.emp_eval_score : null;
      if (score === null) return;
      const moduleLabel = extractModuleLabelForPlot(lesson.lesson_number, lesson.lesson_description);
      if (!moduleLabel || !MODULE_FEATURE_SET.has(moduleLabel)) return;
      const prev = moduleScores[moduleLabel];
      if (prev === undefined || score > prev) moduleScores[moduleLabel] = score;
    });
  }

  return MODEL_FEATURES.map((module) => ({
    module,
    score: moduleScores[module] ?? null,
  }));
}

function buildModuleScoresByStudentFromLessons(lessons) {
  const byStudent = new Map();

  lessons.forEach((lesson) => {
    if (!lesson?.student_name) return;
    const score = Number.isFinite(lesson.emp_eval_score) ? lesson.emp_eval_score : null;
    if (score === null) return;
    const moduleLabel = extractModuleLabelForPlot(lesson.lesson_number, lesson.lesson_description);
    if (!moduleLabel || !MODULE_FEATURE_SET.has(moduleLabel)) return;

    if (!byStudent.has(lesson.student_name)) byStudent.set(lesson.student_name, {});
    const rowScores = byStudent.get(lesson.student_name);
    const prev = rowScores[moduleLabel];
    if (prev === undefined || score > prev) rowScores[moduleLabel] = score;
  });

  return byStudent;
}

function buildModuleScoresByStudentFromObjectives(objectiveRows) {
  const lessonMap = new Map();
  objectiveRows.forEach((row) => {
    if (!row?.student_name) return;
    const lessonKey =
      row.LESSON_DS_ID ||
      `${row.student_name || ""}|||${row.LESSON_NUMBER || row.lesson_number || ""}|||${
        row.lesson_start || ""
      }`;

    if (!lessonMap.has(lessonKey)) {
      lessonMap.set(lessonKey, {
        studentName: row.student_name,
        lessonNumber: row.LESSON_NUMBER ?? row.lesson_number,
        lessonDescription: row.lesson_description,
        scores: [],
      });
    }

    const score = Number.isFinite(row.raw_score) ? row.raw_score : null;
    if (score !== null) lessonMap.get(lessonKey).scores.push(score);
  });

  const byStudent = new Map();
  lessonMap.forEach((lesson) => {
    const lessonScore = mean(lesson.scores);
    if (lessonScore === null) return;
    const moduleLabel = extractModuleLabelForPlot(lesson.lessonNumber, lesson.lessonDescription);
    if (!moduleLabel || !MODULE_FEATURE_SET.has(moduleLabel)) return;

    if (!byStudent.has(lesson.studentName)) byStudent.set(lesson.studentName, {});
    const rowScores = byStudent.get(lesson.studentName);
    const prev = rowScores[moduleLabel];
    if (prev === undefined || lessonScore > prev) rowScores[moduleLabel] = lessonScore;
  });

  return byStudent;
}

function buildModuleScoresForPlot(app, lessons, objectiveRows, studentFilter) {
  if (!app) return null;

  const byStudent =
    app.schema === "gradesheet_item"
      ? buildModuleScoresByStudentFromObjectives(objectiveRows)
      : buildModuleScoresByStudentFromLessons(lessons);

  if (studentFilter !== "ALL") {
    const moduleScores = byStudent.get(studentFilter);
    if (!moduleScores) return null;
    return MODEL_FEATURES.map((module) => ({
      module,
      score: moduleScores[module] ?? null,
    }));
  }

  const batch = {};
  MODEL_FEATURES.forEach((module) => {
    const vals = [];
    byStudent.forEach((moduleScores) => {
      const score = moduleScores[module];
      if (score !== undefined && score !== null) vals.push(score);
    });
    batch[module] = vals.length ? mean(vals) : null;
  });

  return MODEL_FEATURES.map((module) => ({
    module,
    score: batch[module],
  }));
}

export function useDashboardData() {
  const [app, setApp] = useState(null);
  const [predictions, setPredictions] = useState(null);
  const [status, setStatus] = useState({ msg: "No file loaded yet.", warn: false });
  const [historicalPassAverages, setHistoricalPassAverages] = useState(null);
  const [isUploadAnimating, setIsUploadAnimating] = useState(false);
  const [isInferencing, setIsInferencing] = useState(false);
  const uploadTimerRef = useRef(null);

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

  useEffect(() => {
    let active = true;
    const loadHistorical = async () => {
      try {
        let rows;
        try {
          rows = await readRowsFromPowerTable("Student Growth Record");
        } catch (powerErr) {
          console.warn("PowerApps table load failed, falling back to bundled CSV.", powerErr);
          rows = readRowsFromText(historicalCsv);
        }
        const passRows = rows.filter((row) => toNumber(row.AWC_stream_binary) === 1);
        const averages = {};
        MODEL_FEATURES.forEach((module) => {
          const vals = passRows
            .map((row) => toNumber(row[module]))
            .filter((v) => v !== null);
          averages[module] = vals.length ? mean(vals) : null;
        });
        if (active) {
          setHistoricalPassAverages(averages);
        }
      } catch (err) {
        console.error(err);
      }
    };

    loadHistorical();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => () => {
    if (uploadTimerRef.current) clearTimeout(uploadTimerRef.current);
  }, []);

  /* ── File handlers ────────────────────────────────────────────────────── */
  const handleScoresFile = useCallback(async (file) => {
    try {
      if (uploadTimerRef.current) clearTimeout(uploadTimerRef.current);
      setIsUploadAnimating(true);
      uploadTimerRef.current = setTimeout(() => {
        setIsUploadAnimating(false);
        uploadTimerRef.current = null;
      }, 1500);

      setStatus({ msg: `Loading ${file.name}…`, warn: false });
      const rows = await readRowsFromFile(file);
      if (!rows.length) {
        setStatus({ msg: "The selected file is empty.", warn: true });
        return;
      }
      const built = buildAppData(rows);
      setApp(built);
      setPredictions(null);
      const modeLabel =
        built.schema === "gradesheet_item" ? "GradesheetItem schema" : "Old LM schema";
      const baseMsg = `Loaded ${file.name} · ${modeLabel} · ${built.lesson_df.length} lessons · ${built.objective_rows.length} scored objectives`;

      if (built.schema !== "gradesheet_item") {
        setStatus({
          msg: `${baseMsg} · Predictions require GradesheetItem data`,
          warn: true,
        });
        return;
      }

      setIsInferencing(true);
      setStatus({ msg: `${baseMsg} · Running model inference…`, warn: false });
      const { predictions: inferred, warning } = await buildPredictionsFromApp(built);
      setIsInferencing(false);
      if (inferred) {
        setPredictions(inferred);
        setStatus({
          msg: `${baseMsg} · ${inferred.rows.length} predictions generated`,
          warn: false,
        });
        return;
      }

      setStatus({
        msg: `${baseMsg} · ${warning || "No predictions generated"}`,
        warn: true,
      });
    } catch (err) {
      console.error(err);
      setIsInferencing(false);
      const msg = err.message || "Could not read the file.";
      setStatus({ msg, warn: true });
      alert(msg + " Open the browser console for more detail.");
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
      const fallback = app?.schema === "gradesheet_item"
        ? "Upload scores file to run predictions"
        : "Predictions require GradesheetItem data";
      return {
        bwc: "—",
        fighter: "—",
        bwcNote: predictions ? "No matching record" : fallback,
        fighterNote: predictions ? "No matching record" : fallback,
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
  }, [predictions, studentFilter, lessons, app]);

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

  const selectedStudentModuleScores = useMemo(() => {
    if (!app) return null;
    return buildModuleScoresForPlot(app, lessons, objectiveRows, studentFilter);
  }, [app, lessons, objectiveRows, studentFilter]);

  const historicalModuleAverages = useMemo(() => {
    if (!historicalPassAverages) return null;
    return MODEL_FEATURES.map((module) => ({
      module,
      avg: historicalPassAverages[module] ?? null,
    }));
  }, [historicalPassAverages]);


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
    selectedStudentModuleScores,
    historicalModuleAverages,
    isUploadAnimating,
    isInferencing,
    // handlers
    handleScoresFile,
  };
}
