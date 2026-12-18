import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User as FirebaseUser,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

// Least-privilege provider for Google Sign-In & Profile Sync (name, email, photo only).
const loginProvider = new GoogleAuthProvider();
loginProvider.addScope('https://www.googleapis.com/auth/userinfo.email');
loginProvider.addScope('https://www.googleapis.com/auth/userinfo.profile');
loginProvider.setCustomParameters({ prompt: 'select_account' });

// Optional elevated provider requested only when the user chooses to send OTP emails via Gmail.
const gmailSenderProvider = new GoogleAuthProvider();
gmailSenderProvider.addScope('https://www.googleapis.com/auth/userinfo.email');
gmailSenderProvider.addScope('https://www.googleapis.com/auth/userinfo.profile');
gmailSenderProvider.addScope('https://www.googleapis.com/auth/gmail.send');
gmailSenderProvider.setCustomParameters({ prompt: 'select_account' });

let isSigningIn = false;
// Access token is cached strictly in JS memory (never localStorage or sessionStorage).
let cachedAccessToken: string | null = null;

export const initGoogleAuth = (
  onAuthSuccess?: (user: FirebaseUser, token: string) => void,
  onAuthClear?: () => void
) => {
  return onAuthStateChanged(auth, (user: FirebaseUser | null) => {
    if (user && cachedAccessToken) {
      onAuthSuccess?.(user, cachedAccessToken);
    } else if (!isSigningIn) {
      cachedAccessToken = null;
      onAuthClear?.();
    }
  });
};

export const googleSignIn = async (): Promise<{
  user: FirebaseUser;
  accessToken: string;
}> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, loginProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Unable to obtain Google access token. Please try again.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const connectGmailSender = async (): Promise<{
  user: FirebaseUser;
  accessToken: string;
}> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, gmailSenderProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Unable to obtain Gmail sender permission. Please try again.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const getGoogleAccessToken = (): string | null => {
  return cachedAccessToken;
};

export const googleSignOut = async (): Promise<void> => {
  cachedAccessToken = null;
  try {
    await auth.signOut();
  } catch {
    // Ignore sign-out errors if no active Firebase session
  }
};
