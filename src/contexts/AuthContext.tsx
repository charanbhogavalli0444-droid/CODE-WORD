import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { ADMIN_EMAIL, auth, googleProvider } from '../lib/firebase';
import {
  ensureUserProfile,
  getDoctorProfile,
} from '../services/codewordService';
import type { DoctorProfile, UserProfile } from '../types/codeword';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  userProfile: UserProfile | null;
  doctorProfile: DoctorProfile | null;
  isAdmin: boolean;
  isApprovedDoctor: boolean;
  signInWithGoogle: () => Promise<User>;
  signOut: () => Promise<void>;
  refreshProfiles: () => Promise<void>;
  error: string | null;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [doctorProfile, setDoctorProfile] = useState<DoctorProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inFlightProfilesRef = useRef<Map<string, Promise<void>>>(new Map());

  const loadProfiles = useCallback(async (firebaseUser: User | null) => {
    if (!firebaseUser) {
      setUserProfile(null);
      setDoctorProfile(null);
      return;
    }

    const existing = inFlightProfilesRef.current.get(firebaseUser.uid);
    if (existing) {
      return existing;
    }

    const promise = (async () => {
      try {
        const [patientProf, docProf] = await Promise.all([
          ensureUserProfile(firebaseUser.uid, firebaseUser.displayName || 'Patient'),
          getDoctorProfile(firebaseUser.uid),
        ]);
        setUserProfile(patientProf);
        setDoctorProfile(docProf);
        setError(null);
      } catch (err) {
        console.error('Failed loading user profile:', err);
        setError('Unable to load account profile. Please try signing in again.');
      } finally {
        inFlightProfilesRef.current.delete(firebaseUser.uid);
      }
    })();

    inFlightProfilesRef.current.set(firebaseUser.uid, promise);
    return promise;
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      await loadProfiles(firebaseUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, [loadProfiles]);

  const signInWithGoogle = useCallback(async () => {
    setError(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      await loadProfiles(result.user);
      return result.user;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed.';
      if (!msg.includes('popup-closed-by-user')) {
        setError('Could not complete Google Sign-In. Please try again.');
      }
      throw err;
    }
  }, [loadProfiles]);

  const signOut = useCallback(async () => {
    await firebaseSignOut(auth);
    setUser(null);
    setUserProfile(null);
    setDoctorProfile(null);
  }, []);

  const refreshProfiles = useCallback(async () => {
    await loadProfiles(auth.currentUser);
  }, [loadProfiles]);

  const isAdmin = Boolean(
    user &&
      user.emailVerified &&
      user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase(),
  );

  const isApprovedDoctor = Boolean(
    doctorProfile && doctorProfile.verificationStatus === 'approved',
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      authReady,
      userProfile,
      doctorProfile,
      isAdmin,
      isApprovedDoctor,
      signInWithGoogle,
      signOut,
      refreshProfiles,
      error,
    }),
    [
      user,
      authReady,
      userProfile,
      doctorProfile,
      isAdmin,
      isApprovedDoctor,
      signInWithGoogle,
      signOut,
      refreshProfiles,
      error,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
