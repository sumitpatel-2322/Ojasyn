import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import { apiClient, parseApiError } from "../../api/client";

const STORAGE_KEY = "ojasyn_auth_v1";

function loadStoredAuth() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveStoredAuth({ accessToken, refreshToken, activeOrgId }) {
  try {
    if (!accessToken) {
      localStorage.removeItem(STORAGE_KEY);
      return;
    }
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        accessToken,
        refreshToken: refreshToken || null,
        activeOrgId: activeOrgId || null,
      })
    );
  } catch {
    // ignore storage quota failures
  }
}

function pickDefaultOrgId(memberships = [], currentOrgId = null) {
  if (!Array.isArray(memberships) || memberships.length === 0) return null;
  if (currentOrgId && memberships.some((m) => m.organization_id === currentOrgId)) {
    return currentOrgId;
  }
  const activeBoth = memberships.find(
    (m) => m.membership_status === "ACTIVE" && m.organization_status === "ACTIVE"
  );
  if (activeBoth) return activeBoth.organization_id;
  const activeMembership = memberships.find((m) => m.membership_status === "ACTIVE");
  return (activeMembership || memberships[0]).organization_id;
}

export const fetchPermissions = createAsyncThunk(
  "auth/fetchPermissions",
  async (orgId) => {
    if (!orgId) return null;
    try {
      const res = await apiClient.get("/permissions/me", {
        headers: { "X-Organization-Id": orgId },
      });
      return res.data;
    } catch {
      // Expected for external users, super-admin, or non-ACTIVE orgs
      return null;
    }
  }
);

export const fetchMe = createAsyncThunk(
  "auth/fetchMe",
  async (_, { getState, dispatch, rejectWithValue }) => {
    try {
      const res = await apiClient.get("/users/me", { skipOrgHeader: true });
      const data = res.data;
      const currentOrgId = getState().auth.activeOrgId;
      const chosenOrgId = pickDefaultOrgId(data.memberships, currentOrgId);
      if (chosenOrgId) {
        await dispatch(fetchPermissions(chosenOrgId));
      }
      return { ...data, chosenOrgId };
    } catch (err) {
      return rejectWithValue(parseApiError(err));
    }
  }
);

export const bootstrapAuth = createAsyncThunk(
  "auth/bootstrapAuth",
  async (_, { getState, dispatch }) => {
    const { accessToken } = getState().auth;
    if (!accessToken) return null;
    const action = await dispatch(fetchMe());
    if (fetchMe.rejected.match(action)) {
      dispatch(clearAuth());
      return null;
    }
    return action.payload;
  }
);

export const switchOrganization = createAsyncThunk(
  "auth/switchOrganization",
  async (orgId, { dispatch }) => {
    await dispatch(fetchPermissions(orgId));
    return orgId;
  }
);

export const logoutUser = createAsyncThunk(
  "auth/logoutUser",
  async (_, { getState, dispatch }) => {
    const { accessToken, refreshToken } = getState().auth;
    if (accessToken) {
      try {
        await apiClient.post(
          "/auth/logout",
          { refresh_token: refreshToken || null, revoke_all_sessions: false },
          { skipOrgHeader: true }
        );
      } catch {
        // Ignore server logout failures when clearing local session
      }
    }
    dispatch(clearAuth());
  }
);

const stored = loadStoredAuth();

const initialState = {
  accessToken: stored.accessToken || null,
  refreshToken: stored.refreshToken || null,
  activeOrgId: stored.activeOrgId || null,
  user: null,
  memberships: [],
  partnerMemberships: [],
  permissions: null,
  customerProfile: null,
  chemistProfile: null,
  initialized: !stored.accessToken,
  loading: false,
  error: null,
};

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    setSession(state, action) {
      const payload = action.payload || {};
      state.accessToken = payload.access_token || null;
      state.refreshToken = payload.refresh_token || null;
      state.user = payload.user || null;
      state.memberships = payload.memberships || [];
      state.partnerMemberships = payload.partner_memberships || [];
      state.activeOrgId = pickDefaultOrgId(state.memberships, state.activeOrgId);
      state.initialized = true;
      state.error = null;
      saveStoredAuth({
        accessToken: state.accessToken,
        refreshToken: state.refreshToken,
        activeOrgId: state.activeOrgId,
      });
    },
    updateTokens(state, action) {
      const payload = action.payload || {};
      state.accessToken = payload.access_token || state.accessToken;
      state.refreshToken = payload.refresh_token || state.refreshToken;
      if (payload.user) state.user = payload.user;
      if (payload.memberships) state.memberships = payload.memberships;
      saveStoredAuth({
        accessToken: state.accessToken,
        refreshToken: state.refreshToken,
        activeOrgId: state.activeOrgId,
      });
    },
    clearAuth(state) {
      state.accessToken = null;
      state.refreshToken = null;
      state.activeOrgId = null;
      state.user = null;
      state.memberships = [];
      state.partnerMemberships = [];
      state.permissions = null;
      state.customerProfile = null;
      state.chemistProfile = null;
      state.initialized = true;
      state.loading = false;
      state.error = null;
      saveStoredAuth({ accessToken: null });
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchPermissions.fulfilled, (state, action) => {
        state.permissions = action.payload;
      })
      .addCase(fetchMe.pending, (state) => {
        state.loading = true;
      })
      .addCase(fetchMe.fulfilled, (state, action) => {
        const d = action.payload || {};
        state.user = d.user || null;
        state.memberships = d.memberships || [];
        state.partnerMemberships = d.partner_memberships || [];
        state.customerProfile = d.customer_profile || null;
        state.chemistProfile = d.chemist_profile || null;
        state.activeOrgId = d.chosenOrgId || null;
        state.loading = false;
        state.initialized = true;
        saveStoredAuth({
          accessToken: state.accessToken,
          refreshToken: state.refreshToken,
          activeOrgId: state.activeOrgId,
        });
      })
      .addCase(fetchMe.rejected, (state, action) => {
        state.loading = false;
        state.initialized = true;
        state.error = action.payload || null;
      })
      .addCase(bootstrapAuth.fulfilled, (state) => {
        state.initialized = true;
      })
      .addCase(switchOrganization.fulfilled, (state, action) => {
        state.activeOrgId = action.payload || null;
        saveStoredAuth({
          accessToken: state.accessToken,
          refreshToken: state.refreshToken,
          activeOrgId: state.activeOrgId,
        });
      });
  },
});

export const { setSession, updateTokens, clearAuth } = authSlice.actions;

export function getDefaultHomeRoute(authState) {
  if (!authState?.user) return "/login";
  if (authState.user.platform_role === "PLATFORM_SUPER_ADMIN") {
    return "/admin/unrouted";
  }

  const perms = new Set(authState.permissions?.permission_codes || []);
  const activeMembership = (authState.memberships || []).find(
    (m) => m.organization_id === authState.activeOrgId
  );

  if (activeMembership && activeMembership.organization_status !== "ACTIVE") {
    return "/onboarding";
  }

  if (perms.has("complaint.triage") || perms.has("investigation.review")) {
    return "/dashboard/qa";
  }
  if (perms.has("org.manage") || perms.has("membership.invite")) {
    return "/dashboard/org";
  }
  if (perms.has("qc_result.approve") || perms.has("qc_result.record")) {
    return "/dashboard/qc";
  }
  if (perms.has("execution.record") || perms.has("batch.create")) {
    return "/dashboard/production";
  }
  if (perms.has("complaint.read")) {
    return "/dashboard/qa";
  }

  if ((authState.memberships || []).length > 0) {
    return "/onboarding";
  }
  if (authState.chemistProfile) {
    return "/dashboard/chemist";
  }
  if (authState.customerProfile) {
    return "/dashboard/customer";
  }
  return "/dashboard/customer";
}

export default authSlice.reducer;
