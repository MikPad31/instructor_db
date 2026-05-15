import styles from "./Filters.module.css";

export default function Filters({
  app,
  studentFilter, setStudentFilter,
  instructorFilter, setInstructorFilter,
  moduleFilter, setModuleFilter,
  metricFilter, setMetricFilter,
}) {
  return (
    <div className={styles.filters}>
      <div className={styles.filter}>
        <label>Student</label>
        <select value={studentFilter} onChange={(e) => setStudentFilter(e.target.value)}>
          <option value="ALL">All</option>
          {app.students.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      <div className={styles.filter}>
        <label>Instructor</label>
        <select value={instructorFilter} onChange={(e) => setInstructorFilter(e.target.value)}>
          <option value="ALL">All</option>
          {app.instructors.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      <div className={styles.filter}>
        <label>Module / Lesson Type</label>
        <select value={moduleFilter} onChange={(e) => setModuleFilter(e.target.value)}>
          <option value="ALL">All</option>
          {app.modules.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      <div className={styles.filter}>
        <label>Objective metric</label>
        <select value={metricFilter} onChange={(e) => setMetricFilter(e.target.value)}>
          <option value="avg_raw_score">Lowest average raw score</option>
          <option value="objective_low_rate">Highest low-score rate</option>
        </select>
      </div>

    </div>
  );
}
