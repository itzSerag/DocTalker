import axios from "axios";

// Normalize VITE_API from environment
const rawApiUrl = (import.meta.env.VITE_API || "").trim();

export const getApiBaseUrl = (): string => {
  if (!rawApiUrl) return "/api";
  let sanitized = rawApiUrl.replace(/\/+$/, "");
  if (
    !sanitized.startsWith("http://") &&
    !sanitized.startsWith("https://") &&
    !sanitized.startsWith("/")
  ) {
    sanitized = `http://${sanitized}`;
  }
  return sanitized.endsWith("/api") ? sanitized : `${sanitized}/api`;
};

export const API_BASE_URL = getApiBaseUrl();

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true, // Sends and receives the HTTP-only auth cookie
});

// Request interceptor: Attach JWT Bearer token if available and handle FormData
apiClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("token");
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    // When sending FormData, let the browser/axios set multipart/form-data with proper boundary
    if (config.data instanceof FormData && config.headers) {
      delete config.headers["Content-Type"];
    }
    return config;
  },
  (error) => Promise.reject(error),
);

// Interceptor to handle unauthenticated sessions cleanly
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Only warn if not a routine initial session probe to /user/me
      if (!error.config?.url?.includes("/user/me")) {
        console.warn(
          "Session expired or unauthorized request:",
          error.config?.url,
        );
      }
    }
    return Promise.reject(error);
  },
);

export default apiClient;
