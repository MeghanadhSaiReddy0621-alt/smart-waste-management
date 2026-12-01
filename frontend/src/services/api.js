import axios from "axios";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "/api";

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 20000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("ecotrack_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      const isAuthEndpoint = error.config?.url?.includes("/auth/login") || error.config?.url?.includes("/auth/register");
      if (!isAuthEndpoint) {
        localStorage.removeItem("ecotrack_token");
        localStorage.removeItem("ecotrack_user");
        if (window.location.pathname !== "/login") {
          window.location.href = "/login?expired=1";
        }
      }
    }
    return Promise.reject(error);
  }
);

export const resolveMediaUrl = (url) => {
  if (!url) return "";
  if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("blob:") || url.startsWith("data:")) {
    return url;
  }
  // If VITE_API_BASE_URL points to a remote origin (e.g. http://localhost:8000/api), prefix host for /uploads/...
  const base = import.meta.env.VITE_API_BASE_URL;
  if (base && base.startsWith("http")) {
    const origin = base.replace(/\/api\/?$/, "");
    return `${origin}${url}`;
  }
  return url;
};

export default api;
