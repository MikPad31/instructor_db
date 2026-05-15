/**
 * predictionInference.js
 * Runs ONNX inference in the browser using gradesheet-derived features.
 */

import * as ort from "onnxruntime-web";
import ortWasmBase64 from "../embedded/ort-wasm-simd-threaded.jsep.wasm.base64?raw";
import stage1ModelBase64 from "../embedded/stage1_best_model.onnx.base64?raw";
import stage2ModelBase64 from "../embedded/stage2_best_model.onnx.base64?raw";
import { buildPredictionData } from "./schemaBuilders";
import { mean } from "./dataUtils";

export const MODEL_FEATURES = [
  "GH 1",
  "GH 2",
  "GH 3",
  "GH 4",
  "GH 5",
  "GH 6",
  "GH 7",
  "GH 8",
  "GH 9",
  "GH 10",
  "GH 11",
  "GH 12",
  "GH 13",
  "GH 14",
  "GH 15",
  "GH 17",
  "GH 19",
  "GH 21",
  "GH 22",
  "GH 24",
  "GH 25",
  "GH 27",
  "GH 28",
  "GH 29",
  "GH 30",
  "GH 31",
  "GH 32",
  "GH 33",
  "GH 34",
  "GHT",
  "IF 1",
  "IF 2",
  "IF 3",
  "IF 4",
  "IF 5",
  "IF 6",
  "IFT",
];

const FEATURE_SET = new Set(MODEL_FEATURES);

let sessionsPromise = null;

function base64ToUint8Array(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

const ORT_WASM_BINARY = base64ToUint8Array(ortWasmBase64);
const STAGE1_MODEL_BINARY = base64ToUint8Array(stage1ModelBase64);
const STAGE2_MODEL_BINARY = base64ToUint8Array(stage2ModelBase64);

function configureOrt() {
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmBinary = ORT_WASM_BINARY;
}

async function getSessions() {
  if (sessionsPromise) return sessionsPromise;

  configureOrt();

  const sessionOptions = {
    executionProviders: ["wasm"],
  };

  sessionsPromise = Promise.all([
    ort.InferenceSession.create(STAGE1_MODEL_BINARY, sessionOptions),
    ort.InferenceSession.create(STAGE2_MODEL_BINARY, sessionOptions),
  ]).then(([stage1, stage2]) => ({ stage1, stage2 }));

  return sessionsPromise;
}

function extractModuleLabel(lessonNumber, lessonDescription) {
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

function buildFeatureEntriesFromLessons(lessons) {
  const byStudent = new Map();
  const rawIdByStudent = new Map();

  lessons.forEach((lesson) => {
    if (!lesson?.student_name) return;

    if (lesson.student_id_raw && !rawIdByStudent.has(lesson.student_name)) {
      rawIdByStudent.set(lesson.student_name, String(lesson.student_id_raw));
    }

    const moduleLabel = extractModuleLabel(lesson.lesson_number, lesson.lesson_description);
    if (!moduleLabel || !FEATURE_SET.has(moduleLabel)) return;

    const score = Number.isFinite(lesson.emp_eval_score) ? lesson.emp_eval_score : null;
    if (score === null) return;

    if (!byStudent.has(lesson.student_name)) byStudent.set(lesson.student_name, {});
    const row = byStudent.get(lesson.student_name);
    const prev = row[moduleLabel];
    if (prev === undefined || score > prev) row[moduleLabel] = score;
  });

  const entries = [];
  byStudent.forEach((moduleScores, studentName) => {
    const rawId = rawIdByStudent.get(studentName) || studentName;
    entries.push({ studentName, rawId, moduleScores });
  });

  return entries
    .filter((entry) => !/^\d+w/i.test(entry.rawId))
    .sort((a, b) => a.studentName.localeCompare(b.studentName));
}

function buildFeatureEntriesFromObjectives(objectiveRows) {
  const lessonMap = new Map();
  const rawIdByStudent = new Map();

  objectiveRows.forEach((row) => {
    if (!row?.student_name) return;
    if (row.student_id_raw && !rawIdByStudent.has(row.student_name)) {
      rawIdByStudent.set(row.student_name, String(row.student_id_raw));
    }
    const lessonKey =
      row.LESSON_DS_ID ||
      `${row.student_name || ""}|||${row.LESSON_NUMBER || row.lesson_number || ""}|||${
        row.lesson_start || ""
      }|||${row.lesson_description || ""}`;

    if (!lessonMap.has(lessonKey)) {
      lessonMap.set(lessonKey, {
        studentName: row.student_name,
        rawId: row.student_id_raw || row.student_name,
        lessonNumber: row.LESSON_NUMBER ?? row.lesson_number,
        lessonDescription: row.lesson_description,
        scores: [],
      });
    }

    const score = Number.isFinite(row.raw_score) ? row.raw_score : null;
    if (score === null) return;
    lessonMap.get(lessonKey).scores.push(score);
  });

  const lessons = Array.from(lessonMap.values())
    .map((lesson) => ({
      ...lesson,
      lessonScore: mean(lesson.scores),
    }))
    .filter((lesson) => lesson.lessonScore !== null);

  const byStudent = new Map();
  lessons.forEach((lesson) => {
    if (!lesson.studentName) return;
    const moduleLabel = extractModuleLabel(lesson.lessonNumber, lesson.lessonDescription);
    if (!moduleLabel || !FEATURE_SET.has(moduleLabel)) return;

    if (!byStudent.has(lesson.studentName)) byStudent.set(lesson.studentName, {});
    const rowScores = byStudent.get(lesson.studentName);
    const prev = rowScores[moduleLabel];
    if (prev === undefined || lesson.lessonScore > prev) rowScores[moduleLabel] = lesson.lessonScore;
  });

  const entries = [];
  byStudent.forEach((moduleScores, studentName) => {
    const rawId = rawIdByStudent.get(studentName) || studentName;
    entries.push({ studentName, rawId, moduleScores });
  });

  return entries
    .filter((entry) => !/^\d+w/i.test(entry.rawId))
    .sort((a, b) => a.studentName.localeCompare(b.studentName));
}

function buildFeatureMatrixFromLessons(lessons) {
  const filtered = buildFeatureEntriesFromLessons(lessons);

  const rowCount = filtered.length;
  const colCount = MODEL_FEATURES.length;
  const data = new Float32Array(rowCount * colCount);

  filtered.forEach((entry, rowIdx) => {
    const offset = rowIdx * colCount;
    MODEL_FEATURES.forEach((feature, colIdx) => {
      const value = entry.moduleScores[feature];
      data[offset + colIdx] = value === undefined ? Number.NaN : Number(value);
    });
  });

  return {
    students: filtered.map((entry) => entry.rawId),
    data,
    colCount,
  };
}

function buildFeatureMatrixFromObjectives(objectiveRows) {
  const filtered = buildFeatureEntriesFromObjectives(objectiveRows);

  const rowCount = filtered.length;
  const colCount = MODEL_FEATURES.length;
  const data = new Float32Array(rowCount * colCount);

  filtered.forEach((entry, rowIdx) => {
    const offset = rowIdx * colCount;
    MODEL_FEATURES.forEach((feature, colIdx) => {
      const value = entry.moduleScores[feature];
      data[offset + colIdx] = value === undefined ? Number.NaN : Number(value);
    });
  });

  return {
    students: filtered.map((entry) => entry.rawId),
    data,
    colCount,
  };
}

function entriesToFeatureRows(entries) {
  return entries.map((entry) => {
    const row = { STUDENT_ID: entry.rawId, STUDENT_NAME: entry.studentName };
    MODEL_FEATURES.forEach((feature) => {
      row[feature] = entry.moduleScores[feature] ?? null;
    });
    return row;
  });
}

export function buildInferenceFeatureRows(app) {
  if (!app) return [];
  const entries =
    app.schema === "gradesheet_item"
      ? buildFeatureEntriesFromObjectives(app.objective_rows)
      : buildFeatureEntriesFromLessons(app.lesson_df);
  return entriesToFeatureRows(entries);
}

function extractProbabilities(outputMap) {
  const outputs = Object.values(outputMap);
  const probTensor =
    outputs.find((t) => t.dims.length === 2 && t.dims[1] >= 2) ||
    outputs.find((t) => t.dims.length === 1);

  if (!probTensor) throw new Error("Model output does not contain probabilities.");

  const { data, dims } = probTensor;
  if (dims.length === 2) {
    const stride = dims[1];
    const probs = new Array(dims[0]);
    for (let i = 0; i < dims[0]; i += 1) {
      probs[i] = data[i * stride + 1];
    }
    return probs;
  }

  return Array.from(data);
}

async function runStage(session, data, rowCount, colCount) {
  const inputName = session.inputNames[0];
  const tensor = new ort.Tensor("float32", data, [rowCount, colCount]);
  const outputMap = await session.run({ [inputName]: tensor });
  return extractProbabilities(outputMap);
}

function buildPassSubset(data, passIndices, colCount) {
  const subset = new Float32Array(passIndices.length * colCount);
  passIndices.forEach((rowIdx, passIdx) => {
    const srcStart = rowIdx * colCount;
    const destStart = passIdx * colCount;
    for (let i = 0; i < colCount; i += 1) {
      subset[destStart + i] = data[srcStart + i];
    }
  });
  return subset;
}

export async function buildPredictionsFromApp(app) {
  if (!app) {
    return { predictions: null, warning: "No data available for inference." };
  }

  const featureSource =
    app.schema === "gradesheet_item" ? app.objective_rows : app.lesson_df;

  if (!featureSource?.length) {
    return { predictions: null, warning: "No rows available for inference." };
  }

  const { students, data, colCount } =
    app.schema === "gradesheet_item"
      ? buildFeatureMatrixFromObjectives(featureSource)
      : buildFeatureMatrixFromLessons(featureSource);
  if (!students.length) {
    return { predictions: null, warning: "No valid students matched model features." };
  }

  const sessions = await getSessions();
  const stage1Probs = await runStage(sessions.stage1, data, students.length, colCount);
  const stage1Preds = stage1Probs.map((p) => (p >= 0.5 ? 1 : 0));

  const stage2ProbsAll = new Array(students.length).fill(0);
  const stage2PredsAll = new Array(students.length).fill(0);
  const passIndices = stage1Preds
    .map((pred, idx) => (pred === 1 ? idx : -1))
    .filter((idx) => idx >= 0);

  if (passIndices.length) {
    const passData = buildPassSubset(data, passIndices, colCount);
    const stage2Probs = await runStage(sessions.stage2, passData, passIndices.length, colCount);

    passIndices.forEach((rowIdx, passIdx) => {
      const prob = stage2Probs[passIdx] ?? 0;
      stage2ProbsAll[rowIdx] = prob;
      stage2PredsAll[rowIdx] = prob >= 0.5 ? 1 : 0;
    });
  }

  const predictionRows = students.map((student, idx) => ({
    STUDENT_ID: student,
    pred_bwc: stage1Preds[idx],
    prob_bwc: stage1Probs[idx],
    pred_fighter: stage2PredsAll[idx],
    prob_fighter: stage2ProbsAll[idx],
  }));

  return { predictions: buildPredictionData(predictionRows), rows: predictionRows };
}
