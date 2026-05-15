import { getPowerSdkInstance } from "@pa-client/power-code-sdk";

const POWER_DATA_SOURCES_INFO = {
  // Support both the human-friendly display name and the Dataverse entity set name
  "Student Growth Record": {
    tableId: "cr0d9_studentgrowthrecords",
    apis: {},
  },
  "cr0d9_studentgrowthrecords": {
    tableId: "cr0d9_studentgrowthrecords",
    apis: {},
  },
};

export async function readRowsFromPowerTable(tableName = "cr0d9_studentgrowthrecords") {
  const runtime = getPowerSdkInstance(POWER_DATA_SOURCES_INFO);

  // Prefer the provided tableName if it matches a configured data source key.
  // Otherwise fall back to the Dataverse entity set name.
  const lookupName = POWER_DATA_SOURCES_INFO[tableName]
    ? tableName
    : "cr0d9_studentgrowthrecords";

  const result = await runtime.Data.retrieveMultipleRecordsAsync(lookupName);

  if (!result?.success) {
    throw result?.error || new Error(`Failed to load PowerApps table: ${tableName}`);
  }

  return result.data || [];
}
