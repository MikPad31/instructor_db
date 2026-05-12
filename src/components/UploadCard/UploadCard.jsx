import styles from "./UploadCard.module.css";

export default function UploadCard({ status, onScoresFile, onPredictionFile }) {
  return (
    <div className={`card ${styles.uploadCard}`}>
      <div className={styles.uploadRow}>
        <div className={styles.uploadGrid}>
          <div className={styles.uploadBox}>
            <label className={styles.uploadLabel} htmlFor="fileInput">
              Upload Scores File
            </label>
            <input
              id="fileInput"
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onScoresFile(f);
              }}
            />
            <div className={styles.uploadHelper}>
              Excel / CSV with gradesheet scores and events.
            </div>
          </div>

          <div className={styles.uploadBox}>
            <label className={styles.uploadLabel} htmlFor="predictionFileInput">
              Upload Prediction File
            </label>
            <input
              id="predictionFileInput"
              type="file"
              accept=".csv,.xlsx,.xls"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onPredictionFile(f);
              }}
            />
            <div className={styles.uploadHelper}>
              CSV / Excel containing <strong>prob_bwc</strong> and{" "}
              <strong>prob_fighter</strong>.
            </div>
          </div>
        </div>

        <div className={styles.statusRow}>
          <span className="pill">Scores File → Dashboard</span>
          <span className="pill">Prediction File → KPI Boxes</span>
          <div className={`${styles.status}${status.warn ? ` ${styles.warn}` : ""}`}>
            {status.msg}
          </div>
        </div>
      </div>
    </div>
  );
}
