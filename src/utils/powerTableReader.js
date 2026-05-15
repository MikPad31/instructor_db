import { getPowerSdkInstance } from "@pa-client/power-code-sdk";

const POWER_DATA_SOURCES_INFO = {
  "Student Growth Record": {
    tableId: "cr0d9_studentgrowthrecord",
    apis: {},
  },
};

export async function readRowsFromPowerTable(tableName = "Student Growth Record") {
  const runtime = getPowerSdkInstance(POWER_DATA_SOURCES_INFO);
  const result = await runtime.Data.retrieveMultipleRecordsAsync(tableName);

  if (!result?.success) {
    throw result?.error || new Error(`Failed to load PowerApps table: ${tableName}`);
  }

  return result.data || [];
}
