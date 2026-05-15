import styles from "./UploadCard.module.css";

export default function UploadCard({ status, isUploading, isInferencing, onScoresFile }) {
  const showSpinner = isUploading || isInferencing;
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
              Excel / CSV with gradesheet scores and events. Predictions run automatically.
            </div>
          </div>
        </div>

        <div className={styles.statusRow}>
          <span className="pill">Scores File → Dashboard + Predictions</span>
          <div className={`${styles.status}${status.warn ? ` ${styles.warn}` : ""}`}>
            {showSpinner && <span className={styles.spinner} aria-hidden="true" />}
            <span>{status.msg}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
