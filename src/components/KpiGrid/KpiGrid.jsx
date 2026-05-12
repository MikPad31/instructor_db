import styles from "./KpiGrid.module.css";

function KpiCard({ label, value, note }) {
  return (
    <div className="card">
      <div className={styles.kpiLabel}>{label}</div>
      <div className={styles.kpiValue}>{value}</div>
      <div className={styles.kpiNote}>{note}</div>
    </div>
  );
}

export default function KpiGrid({ app, kpis, predKpis }) {
  const avgNote =
    app.schema === "gradesheet_item"
      ? "Mean of average objective score per lesson"
      : "Mean EMP_EVAL_SCORE";

  return (
    <div className={styles.kpis}>
      <KpiCard label="Students" value={kpis.students ?? 0} note="In filtered view" />
      <KpiCard label="Lessons" value={kpis.lessonCount ?? 0} note="Lesson-level records" />
      <KpiCard label="Avg lesson score" value={kpis.avg} note={avgNote} />
      <KpiCard
        label="Low lesson rate"
        value={kpis.lowLesson}
        note={`Lessons with score < ${app.lessonThreshold}`}
      />
      <KpiCard
        label="Low objective rate"
        value={kpis.lowObjective}
        note={`Objectives with raw score ≤ ${app.objectiveThreshold}`}
      />
      <KpiCard label="BWC pass probability" value={predKpis.bwc} note={predKpis.bwcNote} />
      <KpiCard label="Fighter probability" value={predKpis.fighter} note={predKpis.fighterNote} />
    </div>
  );
}
