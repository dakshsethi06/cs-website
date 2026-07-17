export const LOADING_UNLOADING_LABOUR = "Loading/Unloading Labour";

const legacyLoadingServices = ["Loading Labour", "Unloading Labour"];

export const contractorServiceOptions = [
  LOADING_UNLOADING_LABOUR,
  "Chatai Labour",
  "Mixed Labour",
  "Other",
];

export function isLoadingContractorService(service) {
  return [LOADING_UNLOADING_LABOUR, ...legacyLoadingServices, "Mixed Labour", "Other"].includes(service || "");
}

export function isUnloadingContractorService(service) {
  return [LOADING_UNLOADING_LABOUR, ...legacyLoadingServices, "Mixed Labour", "Other"].includes(service || "");
}
