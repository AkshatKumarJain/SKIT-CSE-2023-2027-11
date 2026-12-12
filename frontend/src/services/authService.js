import { setUserRole, clearUserRole } from "./auth";
import { API_BASE_URL, API_REQUEST_HEADERS } from "./apiConfig";

// Share one refresh request across api.js, logout, and other callers.
let refreshPromise = null;

export async function registerAdmin(values) {
  const response = await fetch(`${API_BASE_URL}/api/user/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...API_REQUEST_HEADERS },
    body: JSON.stringify({ ...values, role: "admin" }),
  });
  const data = await response.json().catch(() => null);

  if (!response.ok || !data?.data) {
    throw new Error(data?.message || "Unable to register the admin account.");
  }

  return data.data;
}

export async function loginUser(email, password) {
  const response = await fetch(`${API_BASE_URL}/api/user/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...API_REQUEST_HEADERS,
    },
    body: JSON.stringify({
      email,
      password,
    }),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Login failed");
  }

  const accessToken = data.token?.accessToken;
  const refreshToken = data.token?.refreshToken;

  if (!accessToken) {
    throw new Error("Access token not received.");
  }

  if (!refreshToken) {
    throw new Error("Refresh token not received.");
  }

  localStorage.setItem("accessToken", accessToken);
  localStorage.setItem("refreshToken", refreshToken);

  try {
    const payload = JSON.parse(atob(accessToken.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    const role = payload.role;

    if (!role) {
      throw new Error("User role not found in access token.");
    }

    setUserRole(role);
  } catch {
    clearAuthData();
    throw new Error("Failed to read user role from access token.");
  }

  return data;
}

export function refreshAccessToken() {
  // If another request is already refreshing, reuse its promise.
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = performTokenRefresh().finally(() => {
    refreshPromise = null;
  });

  return refreshPromise;
}

async function performTokenRefresh() {
  const refreshToken = localStorage.getItem("refreshToken");

  if (!refreshToken) {
    throw new Error("Refresh token not found.");
  }

  const response = await fetch(`${API_BASE_URL}/api/user/refresh`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...API_REQUEST_HEADERS,
    },
    body: JSON.stringify({
      refreshToken,
    }),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.message || data.error || "Token refresh failed"
    );
  }

  const newAccessToken = data.newRefreshToken?.accessToken;
  const newRefreshToken = data.newRefreshToken?.refreshToken;

  if (!newAccessToken || !newRefreshToken) {
    throw new Error("New tokens not received.");
  }

  // Save both tokens because the backend rotates the refresh token.
  localStorage.setItem("accessToken", newAccessToken);
  localStorage.setItem("refreshToken", newRefreshToken);

  return data;
}

export async function logoutUser() {
  let accessToken = localStorage.getItem("accessToken");

  if (!accessToken) {
    throw new Error("User is not logged in.");
  }

  let response = await fetch(`${API_BASE_URL}/api/user/logout`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...API_REQUEST_HEADERS,
    },
  });

  if (response.status === 401 || response.status === 403) {
    await refreshAccessToken();

    accessToken = localStorage.getItem("accessToken");

    if (!accessToken) {
      throw new Error("New access token not found.");
    }

    response = await fetch(`${API_BASE_URL}/api/user/logout`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        ...API_REQUEST_HEADERS,
      },
    });
  }

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || data.error || "Logout failed");
  }

  clearAuthData();

  return data;
}

export async function forgotPassword(email) {
  const response = await fetch(
    `${API_BASE_URL}/api/user/forgot-password`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...API_REQUEST_HEADERS,
      },
      body: JSON.stringify({
        email,
      }),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.message ||
        data.error ||
        "Failed to send reset instructions."
    );
  }

  return data;
}

export async function resetPassword(email, newPassword, token) {
  const response = await fetch(
    `${API_BASE_URL}/api/user/reset-password`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...API_REQUEST_HEADERS,
      },
      body: JSON.stringify({
        email,
        newPassword,
        token,
      }),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.message ||
        data.error ||
        "Failed to reset password."
    );
  }

  return data;
}

export function clearAuthData() {
  localStorage.removeItem("accessToken");
  localStorage.removeItem("refreshToken");
  clearUserRole();
}
