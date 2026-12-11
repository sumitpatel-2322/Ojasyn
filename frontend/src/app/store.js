import { configureStore } from "@reduxjs/toolkit";
import authReducer, { clearAuth, updateTokens } from "../features/auth/authSlice";
import { setAuthBridge } from "../api/client";

export const store = configureStore({
  reducer: {
    auth: authReducer,
  },
});

setAuthBridge({
  getState: () => store.getState().auth,
  onRefreshed: (tokenData) => store.dispatch(updateTokens(tokenData)),
  onAuthError: () => store.dispatch(clearAuth()),
});

export default store;
