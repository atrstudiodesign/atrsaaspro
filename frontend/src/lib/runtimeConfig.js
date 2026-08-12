const DEFAULT_FUNCTIONS_BASE = "https://yieztrbgvkzfcghaqfcs.supabase.co/functions/v1";

const configuredFunctionsBase = String(
  process.env.REACT_APP_SUPABASE_FUNCTIONS_URL || DEFAULT_FUNCTIONS_BASE
).trim();

export const FUNCTIONS_BASE = configuredFunctionsBase.replace(/\/+$/, "");
