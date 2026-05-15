import fs from "node:fs";
import * as XLSX from "xlsx";
import * as ort from "onnxruntime-node";

const INPUT_PATH = process.argv[2] || "./sample/208_Scores.csv";
const OUTPUT_FEATURES_PATH = "./sample/208_Inference_Input.csv";
const OUTPUT_INFERENCE_PATH = "./sample/208_Inference_Output.csv";
const STAGE1_MODEL_PATH = "./public/models/stage1_best_model.onnx";
const STAGE2_MODEL_PATH = "./public/models/stage2_best_model.onnx";

const MODEL_FEATURES = [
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

function toNumber(v) {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function mean(arr) {
  if (!arr.length) return null;
  const sum = arr.reduce((acc, v) => acc + v, 0);
  return sum / arr.length;
}

function parseGradesheetTitle(title) {
  const raw = String(title || "").trim();
  const m = raw.match(/^(.+?)\s*-\s*(.+?)\s*-\s*(\d{4}-\d{2}-\d{2})$/);

  if (!m) {
    return {
      studentRaw: raw || null,
      studentName: raw || null,
      lessonNumber: null,
      lessonDescription: raw || null,
    };
  }

  const traineePart = m[1].trim();
  const sortiePart = m[2].trim();

  let student = traineePart;
  const dotIdx = traineePart.indexOf(".");
  if (dotIdx >= 0 && dotIdx < traineePart.length - 1) {
    student = traineePart.slice(dotIdx + 1).trim();
  }

  return {
    studentRaw: traineePart,
    studentName: student,
    lessonNumber: sortiePart,
    lessonDescription: raw,
  };
}

function extractModuleLabel(lessonNumber, lessonDescription) {
  const combined = `${lessonNumber ?? ""} ${lessonDescription ?? ""}`.trim();
  if (!combined) return null;

  let upper = combined.toUpperCase();
  if (upper.includes("SGH 1") || upper.includes("SGH 2") || upper.includes("SGH 3")) {
    return null;
  }

  upper = upper.replace(/\([^)]*\)/g, " ");
  upper = upper.replace(/[+*^]/g, " ");
  upper = upper.replace(/\s+/g, " ").trim();

  if (/\bGHT\b/.test(upper)) return "GHT";
  if (/\bIFT\b/.test(upper)) return "IFT";

  const match = upper.match(/\b(GH|IF)\s*([0-9]{1,2})\b/);
  if (!match) return null;

  return `${match[1]} ${match[2]}`;
}

function readCsvRows(path) {
  const csv = fs.readFileSync(path, "utf-8");
  const workbook = XLSX.read(csv, { type: "string" });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  return XLSX.utils.sheet_to_json(sheet, { defval: null, raw: true });
}

function writeCsv(path, rows, header = null) {
  const sheet = header
    ? XLSX.utils.json_to_sheet(rows, { header })
    : XLSX.utils.json_to_sheet(rows);
  const csv = XLSX.utils.sheet_to_csv(sheet);
  fs.writeFileSync(path, csv);
}

function buildFeatureRows(rawRows) {
  const lessonMap = new Map();

  rawRows.forEach((row) => {
    const titleRaw =
      row["_cr0a6_gradesheetid_value@OData.Community.Display.V1.FormattedValue"];
    const parsed = parseGradesheetTitle(titleRaw);
    const score = toNumber(row["cr0a6_score@OData.Community.Display.V1.FormattedValue"]);
    const lessonKey = titleRaw || `${parsed.studentRaw || ""}|||${parsed.lessonDescription || ""}`;

    if (!lessonMap.has(lessonKey)) {
      lessonMap.set(lessonKey, {
        studentRaw: parsed.studentRaw,
        lessonNumber: parsed.lessonNumber,
        lessonDescription: parsed.lessonDescription,
        scores: [],
      });
    }

    if (score !== null) {
      lessonMap.get(lessonKey).scores.push(score);
    }
  });

  const lessons = Array.from(lessonMap.values())
    .map((lesson) => ({
      ...lesson,
      lessonScore: mean(lesson.scores),
    }))
    .filter((lesson) => lesson.lessonScore !== null);

  const byStudent = new Map();
  lessons.forEach((lesson) => {
    if (!lesson.studentRaw) return;
    if (/^\d+w/i.test(lesson.studentRaw)) return;

    const moduleLabel = extractModuleLabel(lesson.lessonNumber, lesson.lessonDescription);
    if (!moduleLabel || !FEATURE_SET.has(moduleLabel)) return;

    if (!byStudent.has(lesson.studentRaw)) byStudent.set(lesson.studentRaw, {});
    const rowScores = byStudent.get(lesson.studentRaw);
    const prev = rowScores[moduleLabel];
    if (prev === undefined || lesson.lessonScore > prev) {
      rowScores[moduleLabel] = lesson.lessonScore;
    }
  });

  return Array.from(byStudent.entries())
    .sort((a, b) => String(a[0]).localeCompare(String(b[0])))
    .map(([studentId, scores]) => {
      const row = { STUDENT_ID: studentId };
      MODEL_FEATURES.forEach((feature) => {
        row[feature] = scores[feature] ?? null;
      });
      return row;
    });
}

function buildFeatureMatrix(featureRows) {
  const rowCount = featureRows.length;
  const colCount = MODEL_FEATURES.length;
  const data = new Float32Array(rowCount * colCount);
  const students = [];

  featureRows.forEach((row, rowIdx) => {
    students.push(String(row.STUDENT_ID || ""));
    const offset = rowIdx * colCount;
    MODEL_FEATURES.forEach((feature, colIdx) => {
      const value = toNumber(row[feature]);
      data[offset + colIdx] = value === null ? Number.NaN : value;
    });
  });

  return { students, data, rowCount, colCount };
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

async function main() {
  const rawRows = readCsvRows(INPUT_PATH);
  const featureRows = buildFeatureRows(rawRows);
  writeCsv(OUTPUT_FEATURES_PATH, featureRows, ["STUDENT_ID", ...MODEL_FEATURES]);

  const intermediateRows = readCsvRows(OUTPUT_FEATURES_PATH);
  const { students, data, rowCount, colCount } = buildFeatureMatrix(intermediateRows);

  const stage1 = await ort.InferenceSession.create(STAGE1_MODEL_PATH);
  const stage2 = await ort.InferenceSession.create(STAGE2_MODEL_PATH);

  const stage1Probs = await runStage(stage1, data, rowCount, colCount);
  const stage1Preds = stage1Probs.map((p) => (p >= 0.5 ? 1 : 0));

  const stage2ProbsAll = new Array(rowCount).fill(0);
  const stage2PredsAll = new Array(rowCount).fill(0);
  const passIndices = stage1Preds
    .map((pred, idx) => (pred === 1 ? idx : -1))
    .filter((idx) => idx >= 0);

  if (passIndices.length) {
    const passData = buildPassSubset(data, passIndices, colCount);
    const stage2Probs = await runStage(stage2, passData, passIndices.length, colCount);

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

  writeCsv(OUTPUT_INFERENCE_PATH, predictionRows, [
    "STUDENT_ID",
    "pred_bwc",
    "prob_bwc",
    "pred_fighter",
    "prob_fighter",
  ]);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
