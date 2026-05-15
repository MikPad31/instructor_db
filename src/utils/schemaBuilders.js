/**
 * schemaBuilders.js
 * Detects and parses both supported schemas:
 *   - Old LM export (STUDENT_DISPLAY_NAME / INSTRUCTOR_DISPLAY_NAME / LESSON_START_DATE)
 *   - Dataverse GradesheetItem export (cr0a6_* OData columns)
 *
 * Also parses the separate prediction file (STUDENT_ID / prob_bwc / prob_fighter).
 */

import {
  toNumber,
  normalizeName,
  normalizePredictionStudentId,
  parseExcelDate,
  mean,
  hasCols,
} from "./dataUtils";

/* ── Gradesheet title parser ──────────────────────────────────────────────── */
function parseGradesheetTitle(title) {
  const raw = String(title || "").trim();
  const m = raw.match(/^(.+?)\s*-\s*(.+?)\s*-\s*(\d{4}-\d{2}-\d{2})$/);

  if (!m) {
    return {
      student_id_raw: raw || null,
      student_name: raw || null,
      lesson_number: null,
      lesson_start: null,
      module: "Unknown",
      lesson_description: raw || null,
    };
  }

  const traineePart = m[1].trim();
  const sortiePart = m[2].trim();
  const datePart = m[3].trim();

  let student = traineePart;
  const dotIdx = traineePart.indexOf(".");
  if (dotIdx >= 0 && dotIdx < traineePart.length - 1)
    student = traineePart.slice(dotIdx + 1).trim();

  const module = sortiePart.split(/\s+/)[0] || "Unknown";

  return {
    student_id_raw: traineePart || null,
    student_name: normalizeName(student),
    lesson_number: sortiePart,
    lesson_start: parseExcelDate(datePart),
    module,
    lesson_description: raw,
  };
}

/* ── Old LM schema ────────────────────────────────────────────────────────── */
export function buildFromOldLM(rows) {
  const cleaned = rows.map((r) => {
    const critRaw = String(r.OBJECTIVE_CRITICAL ?? "").trim().toUpperCase();
    const hasComment =
      r.OBJECTIVE_COMMENTS !== null &&
      r.OBJECTIVE_COMMENTS !== undefined &&
      String(r.OBJECTIVE_COMMENTS).trim() !== "";

    return {
      ...r,
      student_name_clean: normalizeName(r.STUDENT_DISPLAY_NAME),
      instructor_name_clean: normalizeName(r.INSTRUCTOR_DISPLAY_NAME),
      module_clean: r.MODULE_NAME || "Unknown",
      lesson_start: parseExcelDate(r.LESSON_START_DATE),
      emp_eval_score_num: toNumber(r.EMP_EVAL_SCORE),
      objective_raw_score_num: toNumber(r.OBJECTIVE_RAW_SCORE),
      actual_flight_hours_num: toNumber(r.ACTUAL_FLIGHT_HOURS),
      objective_critical_bool: ["TRUE", "1", "YES", "Y"].includes(critRaw),
      objective_has_comment: hasComment,
    };
  });

  const lessonMap = new Map();
  cleaned.forEach((r) => {
    const lessonId =
      r.LESSON_DS_ID ||
      `${r.STUDENT_ID || "UNK"}|${r.LESSON_NUMBER || "UNK"}|${r.lesson_start || "UNK"}`;

    if (!lessonMap.has(lessonId)) {
      lessonMap.set(lessonId, {
        LESSON_DS_ID: lessonId,
        STUDENT_ID: r.STUDENT_ID ?? null,
        student_name: r.student_name_clean,
        INSTRUCTOR_ID: r.INSTRUCTOR_ID ?? null,
        instructor_name: r.instructor_name_clean,
        module: r.module_clean,
        lesson_number: r.LESSON_NUMBER ?? null,
        lesson_description: r.LESSON_DESCRIPTION ?? null,
        lesson_start: r.lesson_start,
        duty_status: r.DUTY_STATUS_DESCRIPTION ?? null,
        weather: r.WEATHER_CODE_DESCRIPTION ?? null,
        emp_eval_score: r.emp_eval_score_num,
        actual_flight_hours: r.actual_flight_hours_num,
        objective_ids: new Set(),
        critical_objective_count: 0,
        commented_objective_count: 0,
      });
    }

    const lesson = lessonMap.get(lessonId);
    if (r.OBJECTIVE_ID != null && r.OBJECTIVE_ID !== "")
      lesson.objective_ids.add(String(r.OBJECTIVE_ID));
    if (r.objective_critical_bool) lesson.critical_objective_count += 1;
    if (r.objective_has_comment) lesson.commented_objective_count += 1;
  });

  const lesson_df = Array.from(lessonMap.values())
    .map((l) => ({
      ...l,
      objective_count: l.objective_ids.size,
      low_lesson_flag: l.emp_eval_score !== null ? l.emp_eval_score < 4.5 : false,
    }))
    .sort((a, b) => (a.lesson_start || "").localeCompare(b.lesson_start || ""));

  const objective_rows = cleaned
    .filter((r) => r.objective_raw_score_num !== null)
    .map((r) => ({
      STUDENT_ID: r.STUDENT_ID ?? null,
      student_name: r.student_name_clean,
      INSTRUCTOR_ID: r.INSTRUCTOR_ID ?? null,
      instructor_name: r.instructor_name_clean,
      module: r.module_clean,
      LESSON_DS_ID: r.LESSON_DS_ID ?? null,
      LESSON_NUMBER: r.LESSON_NUMBER ?? null,
      lesson_start: r.lesson_start,
      OBJECTIVE_ID: r.OBJECTIVE_ID ?? null,
      objective_description: r.OBJECTIVE_DESCRIPTION ?? null,
      raw_score: r.objective_raw_score_num,
      objective_critical_bool: r.objective_critical_bool,
      objective_has_comment: r.objective_has_comment,
      low_objective_flag: r.objective_raw_score_num <= 3,
      negative_score_flag: r.objective_raw_score_num < 0,
    }));

  return {
    schema: "old_lm",
    lessonScoreLabel: "EMP_EVAL_SCORE",
    lessonThreshold: 4.5,
    objectiveThreshold: 3,
    lesson_df,
    objective_rows,
    students: [...new Set(lesson_df.map((r) => r.student_name).filter(Boolean))].sort(),
    instructors: [...new Set(lesson_df.map((r) => r.instructor_name).filter(Boolean))].sort(),
    modules: [...new Set(lesson_df.map((r) => r.module).filter(Boolean))].sort(),
  };
}

/* ── GradesheetItem (Dataverse) schema ───────────────────────────────────── */
export function buildFromGradesheetItem(rows) {
  const cleaned = rows.map((r) => {
    const titleRaw =
      r["_cr0a6_gradesheetid_value@OData.Community.Display.V1.FormattedValue"];
    const parsedTitle = parseGradesheetTitle(titleRaw);
    const actualScore = toNumber(
      r["cr0a6_score@OData.Community.Display.V1.FormattedValue"]
    );
    const instructorName = normalizeName(
      r["_createdby_value@OData.Community.Display.V1.FormattedValue"]
    );
    const crit = String(
      r["cr0a6_criticality@OData.Community.Display.V1.FormattedValue"] ??
        r["cr0a6_criticality"] ??
        ""
    )
      .trim()
      .toUpperCase();
    const feedback = r["cr0a6_feedbackcomments"];

    return {
      student_id_raw: parsedTitle.student_id_raw,
      student_name_clean: parsedTitle.student_name,
      instructor_name_clean: instructorName,
      module_clean: parsedTitle.module,
      lesson_start:
        parsedTitle.lesson_start ||
        parseExcelDate(r["modifiedon"]) ||
        parseExcelDate(r["createdon"]),
      lesson_number: parsedTitle.lesson_number,
      lesson_description: parsedTitle.lesson_description,
      lesson_id: r["_cr0a6_gradesheetid_value"] || parsedTitle.lesson_description,
      objective_id: r["cr0a6_gradesheetitemsid"] || null,
      objective_description: r["cr0a6_event"] || null,
      raw_score: actualScore,
      expected_score: toNumber(
        r["cr0a6_epl@OData.Community.Display.V1.FormattedValue"] ?? r["cr0a6_epl"]
      ),
      objective_critical_bool: crit === "YES" || crit === "TRUE" || crit === "1",
      objective_has_comment:
        feedback !== null && feedback !== undefined && String(feedback).trim() !== "",
      objective_comment: feedback || null,
    };
  });

  const lessonMap = new Map();
  cleaned.forEach((r) => {
    const lessonId =
      r.lesson_id ||
      `${r.student_name_clean || "UNK"}|${r.lesson_number || "UNK"}|${r.lesson_start || "UNK"}`;

    if (!lessonMap.has(lessonId)) {
      lessonMap.set(lessonId, {
        LESSON_DS_ID: lessonId,
        STUDENT_ID: r.student_name_clean,
        student_id_raw: r.student_id_raw,
        student_name: r.student_name_clean,
        INSTRUCTOR_ID: r.instructor_name_clean,
        instructor_name: r.instructor_name_clean,
        module: r.module_clean || "Unknown",
        lesson_number: r.lesson_number,
        lesson_description: r.lesson_description,
        lesson_start: r.lesson_start,
        duty_status: null,
        weather: null,
        actual_flight_hours: null,
        objective_ids: new Set(),
        critical_objective_count: 0,
        commented_objective_count: 0,
        scores: [],
      });
    }

    const lesson = lessonMap.get(lessonId);
    if (r.objective_id) lesson.objective_ids.add(String(r.objective_id));
    if (r.objective_critical_bool) lesson.critical_objective_count += 1;
    if (r.objective_has_comment) lesson.commented_objective_count += 1;
    if (r.raw_score !== null) lesson.scores.push(r.raw_score);
  });

  const lesson_df = Array.from(lessonMap.values())
    .map((l) => {
      const lessonScore = mean(l.scores);
      return {
        ...l,
        emp_eval_score: lessonScore,
        objective_count: l.objective_ids.size,
        low_lesson_flag: lessonScore !== null ? lessonScore < 4.0 : false,
      };
    })
    .sort((a, b) => (a.lesson_start || "").localeCompare(b.lesson_start || ""));

  const objective_rows = cleaned
    .filter((r) => r.raw_score !== null)
    .map((r) => ({
      STUDENT_ID: r.student_name_clean,
      student_id_raw: r.student_id_raw,
      student_name: r.student_name_clean,
      INSTRUCTOR_ID: r.instructor_name_clean,
      instructor_name: r.instructor_name_clean,
      module: r.module_clean || "Unknown",
      LESSON_DS_ID: r.lesson_id,
      LESSON_NUMBER: r.lesson_number,
      lesson_start: r.lesson_start,
      OBJECTIVE_ID: r.objective_id,
      objective_description: r.objective_description,
      raw_score: r.raw_score,
      expected_score: r.expected_score,
      objective_critical_bool: r.objective_critical_bool,
      objective_has_comment: r.objective_has_comment,
      low_objective_flag: r.raw_score <= 3,
      negative_score_flag: r.raw_score < 0,
    }));

  return {
    schema: "gradesheet_item",
    lessonScoreLabel: "Average objective score per lesson",
    lessonThreshold: 4.0,
    objectiveThreshold: 3,
    lesson_df,
    objective_rows,
    students: [...new Set(lesson_df.map((r) => r.student_name).filter(Boolean))].sort(),
    instructors: [...new Set(lesson_df.map((r) => r.instructor_name).filter(Boolean))].sort(),
    modules: [...new Set(lesson_df.map((r) => r.module).filter(Boolean))].sort(),
  };
}

/* ── Schema detector ─────────────────────────────────────────────────────── */
export function buildAppData(rows) {
  if (hasCols(rows, ["STUDENT_DISPLAY_NAME", "INSTRUCTOR_DISPLAY_NAME", "LESSON_START_DATE"]))
    return buildFromOldLM(rows);

  if (
    hasCols(rows, [
      "cr0a6_event",
      "_cr0a6_gradesheetid_value@OData.Community.Display.V1.FormattedValue",
      "cr0a6_score@OData.Community.Display.V1.FormattedValue",
    ])
  )
    return buildFromGradesheetItem(rows);

  throw new Error(
    "Unsupported schema. Expected either the old LM export or the Dataverse GradesheetItem export."
  );
}

/* ── Prediction file parser ──────────────────────────────────────────────── */
export function buildPredictionData(rows) {
  const required = ["STUDENT_ID", "prob_bwc", "prob_fighter"];
  if (!hasCols(rows, required))
    throw new Error("Prediction file must contain STUDENT_ID, prob_bwc, and prob_fighter.");

  const normalizedRows = rows
    .map((r) => ({
      student_name: normalizePredictionStudentId(r["STUDENT_ID"]),
      prob_bwc: toNumber(r["prob_bwc"]),
      prob_fighter: toNumber(r["prob_fighter"]),
    }))
    .filter((r) => r.student_name && r.prob_bwc !== null && r.prob_fighter !== null);

  const byStudent = {};
  normalizedRows.forEach((r) => {
    byStudent[r.student_name] = r;
  });

  return { rows: normalizedRows, byStudent };
}
