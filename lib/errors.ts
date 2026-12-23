import { FirebaseError } from 'firebase/app';

const NO_MATCH = 'That email and password don\'t match an account. Check them, or create an account.';

const MESSAGES: Record<string, string> = {
  unavailable: 'Can\'t reach Firebase. Check your connection and try again.',
  'permission-denied': 'Firebase refused that. Check that firestore.rules has been deployed to your project.',
  'not-found': 'The Firestore database wasn\'t found. Create it in the Firebase console.',
  'auth/popup-blocked': 'Your browser blocked the sign-in window. Allow pop-ups for this site and try again.',
  'auth/popup-closed-by-user': 'The sign-in window was closed before finishing.',
  'auth/cancelled-popup-request': 'The sign-in window was closed before finishing.',
  'auth/network-request-failed': 'Can\'t reach Firebase. Check your connection and try again.',
  'auth/unauthorized-domain': 'This address isn\'t allowed to sign in. Add it under Authentication > Settings > Authorized domains.',
  'auth/operation-not-allowed': 'This way of signing in is off. Turn it on under Authentication > Sign-in method.',
  'auth/configuration-not-found': 'Sign-in is off. Turn it on under Authentication > Sign-in method.',
  'auth/invalid-credential': NO_MATCH,
  'auth/user-not-found': NO_MATCH,
  'auth/wrong-password': NO_MATCH,
  'auth/email-already-in-use': 'That email already has an account. Sign in instead, or reset its password.',
  'auth/invalid-email': 'That email address isn\'t valid. Check it and try again.',
  'auth/weak-password': 'That password is too short. Use at least 6 characters.',
  'auth/too-many-requests': 'Too many attempts. Wait a few minutes, then try again.',
  'auth/user-disabled': 'This account has been turned off in the Firebase console.',
};

export function describeError(error: unknown): string {
  if (error instanceof FirebaseError) return MESSAGES[error.code] ?? `Firebase reported an error (${error.code}).`;
  return error instanceof Error ? error.message : 'Something went wrong. Try again.';
}
