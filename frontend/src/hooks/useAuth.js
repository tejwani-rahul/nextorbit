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

import { fetchEnrollments } from "../store/slices/learningSlice";
import { setClerkTokenGetter } from "../api/axios";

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

export default function useAuth() {
  const dispatch = useDispatch();
  const { user: clerkUser, isLoaded, isSignedIn } = useUser();
  const { getToken } = useClerkAuth();

  const isAuthenticated = useSelector(selectIsAuthenticated);
  const mongoUser = useSelector(selectUser);
  const syncing = useSelector(selectAuthSyncing);
  const dataLoaded = useSelector(selectDataLoaded);

  // ---- INTERNAL SAFETY FLAGS ----
  const hasSyncedMongo = useRef(false);
  const hasLoadedBackend = useRef(false);
  const hasFetchedEnrollments = useRef(false);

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
   * 2️⃣ Sync Clerk user → MongoDB (FIRST TIME ONLY)
   */
  useEffect(() => {
    if (!isLoaded || !isSignedIn || !clerkUser) return;
    if (mongoUser) return;                  // already synced
    if (syncing) return;                    // already syncing
    if (hasSyncedMongo.current) return;     // prevent second run

    hasSyncedMongo.current = true;

    dispatch(setClerkUser(clerkUser));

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

    dispatch(
      syncUserToMongoDB({
        fullName,
        email,
        profilePhoto,
        signInMethod: hasGoogle ? "google" : "email_password",
      })
    );
  }, [
    isLoaded,
    isSignedIn,
    clerkUser?.id, // ← stable
    mongoUser,
    syncing,
    dispatch,
  ]);

  /**
   * 3️⃣ Load full backend user + enrollments ONCE
   */
  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;
    if (!clerkUser?.id) return;
    if (!mongoUser) return;                 // wait for sync to finish
    if (dataLoaded) return;                 // already loaded
    if (syncing) return;                    // still syncing
    if (hasLoadedBackend.current) return;   // stop duplicate loads

    hasLoadedBackend.current = true;

    dispatch(loadUserFromBackend(clerkUser.id)).then(() => {
      if (!hasFetchedEnrollments.current) {
        hasFetchedEnrollments.current = true;
        dispatch(fetchEnrollments(clerkUser.id));
      }
    });
  }, [
    isLoaded,
    isSignedIn,
    clerkUser?.id,
    mongoUser,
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
