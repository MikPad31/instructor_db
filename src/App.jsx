import { useDashboardData } from "./hooks/useDashboardData";
import UploadCard from "./components/UploadCard/UploadCard";
import Filters from "./components/Filters/Filters";
import KpiGrid from "./components/KpiGrid/KpiGrid";
import ChartsSection from "./components/ChartsSection/ChartsSection";
import TablesSection from "./components/TablesSection/TablesSection";

export default function App() {
  const {
    app,
    status,
    studentFilter, setStudentFilter,
    instructorFilter, setInstructorFilter,
    moduleFilter, setModuleFilter,
    metricFilter, setMetricFilter,
    lessons,
    objectiveRows,
    kpis,
    predKpis,
    classAvgSeries,
    handleScoresFile,
    handlePredictionFile,
  } = useDashboardData();

  return (
    <div className="wrap">
      <h1>Instructor Dashboard</h1>
      <p className="sub">
        Supports both the older LM export and the new GradesheetItem Dataverse schema.
      </p>

      <UploadCard
        status={status}
        onScoresFile={handleScoresFile}
        onPredictionFile={handlePredictionFile}
      />

      {app && (
        <>
          <Filters
            app={app}
            studentFilter={studentFilter} setStudentFilter={setStudentFilter}
            instructorFilter={instructorFilter} setInstructorFilter={setInstructorFilter}
            moduleFilter={moduleFilter} setModuleFilter={setModuleFilter}
            metricFilter={metricFilter} setMetricFilter={setMetricFilter}
          />

          <KpiGrid app={app} kpis={kpis} predKpis={predKpis} />

          <ChartsSection
            app={app}
            lessons={lessons}
            objectiveRows={objectiveRows}
            classAvgSeries={classAvgSeries}
            studentFilter={studentFilter}
            metricFilter={metricFilter}
          />

          <TablesSection lessons={lessons} objectiveRows={objectiveRows} />
        </>
      )}
    </div>
  );
}
