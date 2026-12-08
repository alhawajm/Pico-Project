import { createWathiqaClient } from "@wathiqa/api-client";

export const apiBaseUrl = (typeof window === "undefined" ? process.env.API_BASE_URL : undefined)
  ?? process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000";

export const apiClient = createWathiqaClient({
  baseUrl: apiBaseUrl
});
