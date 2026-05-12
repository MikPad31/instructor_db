import { useMemo } from "react";
import DataTable from "../DataTable/DataTable";
import { mean } from "../../utils/dataUtils";

const LESSON_COLUMNS = [
  { key: "lesson_start", label: "Date" },
  { key: "student_name", label: "Student" },
  { key: "lesson_number", label: "Lesson" },
  { key: "lesson_description", label: "Description" },
  { key: "instructor_name", label: "Instructor" },
  { key: "emp_eval_score", label: "Score" },
  { key: "commented_objective_count", label: "Comments" },
];

const LESSON_FORMATTERS = {
  emp_eval_score: (v) => (v === null ? "" : Number(v).toFixed(2)),
};

const WEAK_COLUMNS = [
  { key: "student_name", label: "Student" },
  { key: "objective_description", label: "Objective" },
  { key: "attempts", label: "Attempts" },
  { key: "avg_raw_score", label: "Avg raw" },
  { key: "low_score_rate", label: "Low-rate" },
  { key: "last_seen", label: "Last seen" },
];

const WEAK_FORMATTERS = {
  avg_raw_score: (v) => (v === null ? "" : Number(v).toFixed(2)),
  low_score_rate: (v) => (v === null ? "" : (Number(v) * 100).toFixed(0) + "%"),
};

export default function TablesSection({ lessons, objectiveRows }) {
  const recentLessons = useMemo(
    () =>
      [...lessons]
        .sort((a, b) => (b.lesson_start || "").localeCompare(a.lesson_start || ""))
        .slice(0, 20),
    [lessons]
  );

  const weakRows = useMemo(() => {
    const grouped = {};
    objectiveRows.forEach((r) => {
      const key = `${r.student_name || ""}|||${r.OBJECTIVE_ID || ""}|||${r.objective_description || ""}`;
      if (!grouped[key]) grouped[key] = [];
      grouped[key].push(r);
    });

    return Object.keys(grouped)
      .map((key) => {
        const arr = grouped[key];
        const sample = arr[0];
        const lastSeen =
          [...arr.map((r) => r.lesson_start).filter(Boolean)].sort().slice(-1)[0] || null;
        return {
          student_name: sample.student_name,
          objective_description: sample.objective_description,
          attempts: arr.length,
          avg_raw_score: mean(arr.map((r) => r.raw_score)),
          low_score_rate: arr.filter((r) => r.low_objective_flag).length / arr.length,
          last_seen: lastSeen,
        };
      })
      .sort((a, b) => {
        const aScore = a.avg_raw_score ?? 999;
        const bScore = b.avg_raw_score ?? 999;
        if (aScore !== bScore) return aScore - bScore;
        return b.low_score_rate - a.low_score_rate;
      })
      .slice(0, 20);
  }, [objectiveRows]);

  return (
    <div className="grid2">
      <div className="card">
        <h2>Recent lessons</h2>
        <div className="table-wrap">
          <DataTable
            columns={LESSON_COLUMNS}
            rows={recentLessons}
            formatters={LESSON_FORMATTERS}
          />
        </div>
      </div>

      <div className="card">
        <h2>Student weak-area table</h2>
        <div className="table-wrap">
          <DataTable
            columns={WEAK_COLUMNS}
            rows={weakRows}
            formatters={WEAK_FORMATTERS}
          />
        </div>
      </div>
    </div>
  );
}
