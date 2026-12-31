import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  browserPopupRedirectResolver,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { auth, googleProvider, testConnection } from '../lib/firebase';
import { clearOutbox } from '../utils/offlineOutbox';
import { clearSensitiveLocalData } from '../utils/preferences';

function mapAuthErrorToTurkish(error: unknown, fallback: string): string {
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code: unknown }).code)
      : '';
  switch (code) {
    case 'auth/invalid-email':
      return 'Geçerli bir e-posta adresi gir.';
    case 'auth/user-disabled':
      return 'Bu hesap devre dışı bırakılmış.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'E-posta veya şifre hatalı.';
    case 'auth/email-already-in-use':
      return 'Bu e-posta adresi zaten kayıtlı. Giriş yapmayı dene.';
    case 'auth/weak-password':
      return 'Şifre en az 6 karakter olmalı.';
    case 'auth/too-many-requests':
      return 'Çok fazla deneme yapıldı. Biraz bekleyip tekrar dene.';
    case 'auth/network-request-failed':
      return 'Bağlantı hatası. İnternetini kontrol et.';
    case 'auth/popup-blocked':
      return 'Tarayıcı açılır pencereyi engelledi. İzin verip tekrar dene.';
    case 'auth/unauthorized-domain':
      return 'Bu alan adı Firebase Authentication Yetkili Alan Adları (Authorized domains) listesinde değil.';
    case 'auth/bad-request':
      return 'Firebase Auth isteği reddedildi. Identity Toolkit API iznini ve yetkili alan adlarını kontrol et.';
    case 'auth/invalid-api-key':
    case 'auth/app-not-authorized':
      return 'Firebase API anahtarı veya uygulama yetkisi geçersiz. Proje ayarlarını kontrol et.';
    case 'auth/web-storage-unsupported':
      return 'Tarayıcı çerez veya depolama erişimini engelledi. Gizli sekme veya üçüncü taraf çerez ayarlarını kontrol et.';
    case 'auth/operation-not-allowed':
      return 'Bu giriş yöntemi Firebase konsolunda henüz aktif değil.';
    case 'auth/internal-error':
      return 'Firebase kimlik doğrulama servisine erişilemedi. Proje ayarlarını kontrol edip tekrar dene.';
    case 'auth/missing-password':
      return 'Lütfen şifreni gir.';
    default:
      return fallback;
  }
}

interface FirebaseContextValue {
  user: User | null;
  emailVerified: boolean;
  authReady: boolean;
  authBusy: boolean;
  authError: string | null;
  authSuccess: string | null;
  clearAuthMessages: () => void;
  signInWithGoogle: () => Promise<User | null>;
  signInWithEmail: (email: string, password: string) => Promise<User | null>;
  signUpWithEmail: (
    name: string,
    email: string,
    password: string,
    username?: string
  ) => Promise<User | null>;
  sendPasswordReset: (email: string) => Promise<boolean>;
  resendVerificationEmail: () => Promise<boolean>;
  refreshEmailVerification: () => Promise<boolean>;
  signOutFirebase: () => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

export function FirebaseProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSuccess, setAuthSuccess] = useState<string | null>(null);

  useEffect(() => {
    void testConnection();
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setEmailVerified(Boolean(nextUser?.emailVerified));
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const clearAuthMessages = useCallback(() => {
    setAuthError(null);
    setAuthSuccess(null);
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    setAuthBusy(true);
    setAuthError(null);
    setAuthSuccess(null);
    try {
      const result = await signInWithPopup(auth, googleProvider, browserPopupRedirectResolver);
      setEmailVerified(Boolean(result.user.emailVerified));
      return result.user;
    } catch (error) {
      const code =
        error && typeof error === 'object' && 'code' in error
          ? String((error as { code: unknown }).code)
          : '';
      if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        setAuthError(mapAuthErrorToTurkish(error, 'Google ile giriş yapılamadı. Lütfen tekrar dene.'));
        console.error(`Google Sign-In error (${code || 'unknown'})`);
      }
      return null;
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<User | null> => {
      setAuthBusy(true);
      setAuthError(null);
      setAuthSuccess(null);
      try {
        const result = await signInWithEmailAndPassword(auth, email.trim(), password);
        setEmailVerified(Boolean(result.user.emailVerified));
        if (!result.user.emailVerified) {
          setAuthSuccess('Devam etmek için e-posta adresini doğrulaman gerekiyor.');
        }
        return result.user;
      } catch (error) {
        setAuthError(mapAuthErrorToTurkish(error, 'Giriş yapılamadı. Tekrar dene.'));
        return null;
      } finally {
        setAuthBusy(false);
      }
    },
    []
  );

  const signUpWithEmail = useCallback(
    async (
      name: string,
      email: string,
      password: string,
      username?: string
    ): Promise<User | null> => {
      setAuthBusy(true);
      setAuthError(null);
      setAuthSuccess(null);
      try {
        const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
        const cleanName = name.trim().slice(0, 40);
        if (cleanName) {
          await updateProfile(result.user, { displayName: cleanName }).catch(() => {});
        }
        const cleanedHandle = (username || '')
          .trim()
          .replace(/^@+/, '')
          .toLowerCase()
          .replace(/[^a-z0-9_.-]/g, '')
          .slice(0, 30);
        if (cleanedHandle) {
          try {
            window.localStorage.setItem(
              `skynet_pending_handle_${result.user.uid}`,
              `@${cleanedHandle}`
            );
          } catch {
            // ignore storage errors
          }
        }
        await sendEmailVerification(result.user).catch(() => {});
        setEmailVerified(Boolean(result.user.emailVerified));
        setAuthSuccess(
          'Hesabın oluşturuldu! Doğrulama postasını e-posta kutunda (ve gereksiz klasöründe) kontrol et.'
        );
        return result.user;
      } catch (error) {
        setAuthError(mapAuthErrorToTurkish(error, 'Kayıt oluşturulamadı. Tekrar dene.'));
        return null;
      } finally {
        setAuthBusy(false);
      }
    },
    []
  );

  const sendPasswordReset = useCallback(async (email: string): Promise<boolean> => {
    setAuthBusy(true);
    setAuthError(null);
    setAuthSuccess(null);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setAuthSuccess(
        'Şifre sıfırlama bağlantısı gönderildi. Gelen kutunu ve gereksiz (spam) klasörünü kontrol et.'
      );
      return true;
    } catch (error) {
      setAuthError(mapAuthErrorToTurkish(error, 'Sıfırlama postası gönderilemedi. Tekrar dene.'));
      return false;
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const resendVerificationEmail = useCallback(async (): Promise<boolean> => {
    const current = auth.currentUser;
    if (!current) return false;
    setAuthBusy(true);
    setAuthError(null);
    setAuthSuccess(null);
    try {
      await sendEmailVerification(current);
      setAuthSuccess('Doğrulama postası tekrar gönderildi.');
      return true;
    } catch (error) {
      setAuthError(mapAuthErrorToTurkish(error, 'Doğrulama postası gönderilemedi.'));
      return false;
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const refreshEmailVerification = useCallback(async (): Promise<boolean> => {
    const current = auth.currentUser;
    if (!current) return false;
    setAuthBusy(true);
    setAuthError(null);
    setAuthSuccess(null);
    try {
      await current.reload();
      if (current.emailVerified) {
        await current.getIdToken(true);
        setUser(current);
        setEmailVerified(true);
        return true;
      }
      setAuthError('E-posta adresin henüz doğrulanmamış görünüyor. Bağlantıya tıkladıktan sonra tekrar dene.');
      return false;
    } catch (error) {
      setAuthError(mapAuthErrorToTurkish(error, 'Doğrulama durumu kontrol edilemedi.'));
      return false;
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const signOutFirebase = useCallback(async (): Promise<void> => {
    setAuthBusy(true);
    setAuthError(null);
    setAuthSuccess(null);
    try {
      await signOut(auth);
      setEmailVerified(false);
    } finally {
      clearOutbox();
      clearSensitiveLocalData({ preserveDeviceLock: true });
      setAuthBusy(false);
    }
  }, []);

  return (
    <FirebaseContext.Provider
      value={{
        user,
        emailVerified,
        authReady,
        authBusy,
        authError,
        authSuccess,
        clearAuthMessages,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        sendPasswordReset,
        resendVerificationEmail,
        refreshEmailVerification,
        signOutFirebase,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
}

export function useFirebase(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase must be used inside FirebaseProvider');
  }
  return ctx;
}
