import { createWathiqaClient } from "@wathiqa/api-client";

// Keep all tablet and display requests same-origin. This avoids CORS and local
// host-name mismatches while keeping the upstream API private to the deployment.
export const apiBaseUrl = "/api/archive";

export const apiClient = createWathiqaClient({
  baseUrl: apiBaseUrl
});
