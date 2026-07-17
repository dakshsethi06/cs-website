// Route through the Next.js app so frontend and backend stay together.
const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || "/api";

/**
 * Generic fetch wrapper with error handling
 * Replace mock implementations with real API calls
 */
async function fetchFromAPI(endpoint, options = {}) {
  const url = `${API_BASE_URL}${endpoint}`;
  const config = {
    headers: {
      "Content-Type": "application/json",
      // Add auth headers here when implementing authentication
      // 'Authorization': `Bearer ${getToken()}`,
    },
    ...options,
  };

  const response = await fetch(url, config);
  if (!response.ok) {
    let message = `API Error: ${response.status} ${response.statusText}`;

    try {
      const errorBody = await response.json();
      if (typeof errorBody?.error === "string") {
        message = errorBody.error;
      } else if (errorBody?.error?.fieldErrors) {
        const fieldMessage = Object.values(errorBody.error.fieldErrors)
          .flat()
          .find(Boolean);
        const formMessage = errorBody.error.formErrors?.find(Boolean);

        if (fieldMessage || formMessage) {
          message = fieldMessage || formMessage;
        }
      }
    } catch {
      // Ignore non-JSON error bodies and use the default message.
    }

    throw new Error(message);
  }
  return response.json();
}

export const api = {
  get: (endpoint) => fetchFromAPI(endpoint, { method: "GET" }),
  post: (endpoint, data) =>
    fetchFromAPI(endpoint, { method: "POST", body: JSON.stringify(data) }),
  put: (endpoint, data) =>
    fetchFromAPI(endpoint, { method: "PUT", body: JSON.stringify(data) }),
  patch: (endpoint, data) =>
    fetchFromAPI(endpoint, { method: "PATCH", body: data ? JSON.stringify(data) : undefined }),
  delete: (endpoint) => fetchFromAPI(endpoint, { method: "DELETE" }),
};

export default api;
