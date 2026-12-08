import { createWathiqaClient } from "@wathiqa/api-client";
import { getAdminToken } from "./auth";

export const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000";
export const publicWebBaseUrl = process.env.NEXT_PUBLIC_WEB_BASE_URL ?? "http://localhost:3000";
export const museumBaseUrl = process.env.NEXT_PUBLIC_MUSEUM_BASE_URL ?? "http://localhost:3001";

export const apiClient = createWathiqaClient({
  baseUrl: apiBaseUrl,
  getAuthToken: getAdminToken
});
