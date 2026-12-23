import { FirebaseError } from 'firebase/app';

const MESSAGES: Record<string, string> = {
  unavailable: 'Can\'t reach Firebase. Check your connection and try again.',
  'permission-denied': 'Firebase refused that. Check that firestore.rules has been deployed to your project.',
  'not-found': 'The Firestore database wasn\'t found. Create it in the Firebase console.',
  'auth/popup-blocked': 'Your browser blocked the sign-in window. Allow pop-ups for this site and try again.',
  'auth/popup-closed-by-user': 'The sign-in window was closed before finishing.',
  'auth/cancelled-popup-request': 'The sign-in window was closed before finishing.',
  'auth/network-request-failed': 'Can\'t reach Firebase. Check your connection and try again.',
  'auth/unauthorized-domain': 'This address isn\'t allowed to sign in. Add it under Authentication > Settings > Authorized domains.',
  'auth/operation-not-allowed': 'Google sign-in is off. Turn it on under Authentication > Sign-in method.',
  'auth/configuration-not-found': 'Google sign-in is off. Turn it on under Authentication > Sign-in method.',
};

export function describeError(error: unknown): string {
  if (error instanceof FirebaseError) return MESSAGES[error.code] ?? `Firebase reported an error (${error.code}).`;
  return error instanceof Error ? error.message : 'Something went wrong. Try again.';
}
