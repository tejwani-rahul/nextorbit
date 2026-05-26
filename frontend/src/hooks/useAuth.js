import { useEffect, useRef } from "react";
import { useUser, useAuth as useClerkAuth } from "@clerk/clerk-react";
import { useDispatch, useSelector } from "react-redux";

import {
  setAuthStatus,
  setClerkUser,
  syncUserToMongoDB,
  loadUserFromBackend,
  selectIsAuthenticated,
  selectUser,
  selectAuthSyncing,
  selectDataLoaded,
} from "../store/slices/authSlice";

import { fetchEnrollments } from "../features/skill-learning/store/learningSlice";
import { setClerkTokenGetter } from "../api/axios";

const authBootstrapInFlightByClerkId = new Map();

const shouldSyncMongoUser = (error) => {
  const message = String(error || '').toLowerCase();
  return (
    message.includes('not synced')
    || message.includes('user not found')
    || message.includes('account not synced')
  );
};

/**
 * useAuth - STABILIZED VERSION
 *
 * Prevents:
 *  - infinite loops
 *  - Clerk re-render loops
 *  - double sync
 *  - repeated data loads
 *
 * Strong guarantees:
 *  1. Clerk → MongoDB sync only once per session
 *  2. loadUserFromBackend only once
 *  3. fetchEnrollments only once
 *  4. All effects depend ONLY on stable values
 */

export default function useAuth(options = {}) {
  const { initialize = false } = options;

  const dispatch = useDispatch();
  const { user: clerkUser, isLoaded, isSignedIn } = useUser();
  const { getToken } = useClerkAuth();

  const isAuthenticated = useSelector(selectIsAuthenticated);
  const mongoUser = useSelector(selectUser);
  const syncing = useSelector(selectAuthSyncing);
  const dataLoaded = useSelector(selectDataLoaded);

  // ---- INTERNAL SAFETY FLAGS ----
  const hasFetchedEnrollments = useRef(false);

  useEffect(() => {
    hasFetchedEnrollments.current = false;
  }, [clerkUser?.id]);

  /**
   * 0️⃣ Set up Clerk token getter for axios
   */
  useEffect(() => {
    if (getToken) {
      setClerkTokenGetter(getToken);
    }
  }, [getToken]);

  /**
   * 1️⃣ Set basic Clerk auth status
   */
  useEffect(() => {
    dispatch(setAuthStatus({ isLoaded, isSignedIn }));
  }, [isLoaded, isSignedIn, dispatch]);

  /**
   * 2️⃣ Bootstrap Mongo user + learning progress ONCE
   *
   * Order:
   * 1. Try /auth/me first (fast path for already-synced users)
   * 2. Only call /auth/sync-user when backend reports missing sync
   * 3. Fetch learning progress once
   */
  useEffect(() => {
    if (!initialize) return;
    if (!isLoaded || !isSignedIn) return;
    if (!clerkUser?.id) return;
    if (dataLoaded) return;                 // already loaded
    if (syncing) return;                    // auth slice is already syncing

    dispatch(setClerkUser(clerkUser));

    const existingBootstrap = authBootstrapInFlightByClerkId.get(clerkUser.id);
    if (existingBootstrap) return;

    const fullName =
      clerkUser.fullName ||
      `${clerkUser.firstName || ""} ${clerkUser.lastName || ""}`.trim() ||
      clerkUser.username ||
      "User";

    const email = clerkUser.primaryEmailAddress?.emailAddress;
    const profilePhoto = clerkUser.imageUrl || "";

    const hasGoogle = clerkUser.externalAccounts?.some(
      (acc) => acc.provider === "google"
    );

    // For email/password signups, check if user has password enabled or if they have email without OAuth
    const hasPassword = clerkUser.passwordEnabled ||
      (clerkUser.primaryEmailAddress && !hasGoogle);

    const bootstrapPromise = (async () => {
      try {
        await dispatch(loadUserFromBackend(clerkUser.id)).unwrap();
      } catch (loadError) {
        if (!shouldSyncMongoUser(loadError)) {
          throw loadError;
        }

        await dispatch(
          syncUserToMongoDB({
            fullName,
            email,
            profilePhoto,
            signInMethod: hasGoogle ? "google" : "email_password",
          })
        ).unwrap();

        await dispatch(loadUserFromBackend(clerkUser.id)).unwrap();
      }

      if (!hasFetchedEnrollments.current) {
        hasFetchedEnrollments.current = true;
        dispatch(fetchEnrollments(clerkUser.id));
      }
    })()
      .catch((error) => {
        console.error('[AUTH] Bootstrap failed:', error);
      })
      .finally(() => {
        authBootstrapInFlightByClerkId.delete(clerkUser.id);
      });

    authBootstrapInFlightByClerkId.set(clerkUser.id, bootstrapPromise);
  }, [
    initialize,
    isLoaded,
    isSignedIn,
    clerkUser?.id,
    dataLoaded,
    syncing,
    dispatch,
  ]);

  return {
    isAuthenticated: isLoaded && isSignedIn,
    clerkUser,
    user: mongoUser,
    dataLoaded,
    syncing,
    loading: !isLoaded || syncing,
  };
}
