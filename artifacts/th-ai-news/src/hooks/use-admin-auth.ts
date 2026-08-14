import { useCallback, useEffect, useState } from "react";
import { setAuthTokenProvider } from "@workspace/api-client-react";
import { auth, googleProvider } from "@/lib/firebase";
import { authenticatedFetch as fetchWithAdminAuth } from "@/lib/authenticated-fetch";
import { onAuthStateChanged, signInWithEmailAndPassword, signInWithPopup, signOut, type User } from "firebase/auth";

export function useAdminAuth() {
  const [adminUser, setAdminUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setAdminUser(user);
      setIsAuthReady(true);
      setAuthError(null);
    });

    setAuthTokenProvider((forceRefresh?: boolean) => auth.currentUser?.getIdToken(forceRefresh) ?? null);

    return () => {
      unsubscribe();
      setAuthTokenProvider(null);
    };
  }, []);

  const getIdToken = useCallback(async (forceRefresh?: boolean) => auth.currentUser?.getIdToken(forceRefresh) ?? null, []);

  const authenticatedFetch = useCallback(
    (url: string, options?: RequestInit) => fetchWithAdminAuth(url, options, getIdToken),
    [getIdToken],
  );

  const handleEmailSignIn = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault();
      setIsSigningIn(true);
      setAuthError(null);
      try {
        await signInWithEmailAndPassword(auth, authEmail, authPassword);
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : "เข้าสู่ระบบไม่สำเร็จ");
      } finally {
        setIsSigningIn(false);
      }
    },
    [authEmail, authPassword],
  );

  const handleGoogleSignIn = useCallback(async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "เข้าสู่ระบบด้วย Google ไม่สำเร็จ");
    } finally {
      setIsSigningIn(false);
    }
  }, []);

  const handleSignOut = useCallback(() => signOut(auth), []);

  return {
    adminUser,
    isAuthReady,
    isAuthenticated: isAuthReady && !!adminUser,
    authEmail,
    setAuthEmail,
    authPassword,
    setAuthPassword,
    authError,
    setAuthError,
    isSigningIn,
    handleEmailSignIn,
    handleGoogleSignIn,
    handleSignOut,
    authenticatedFetch,
  };
}
