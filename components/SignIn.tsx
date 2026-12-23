'use client';

import {
  createUserWithEmailAndPassword, GoogleAuthProvider, sendEmailVerification, sendPasswordResetEmail,
  signInWithCredential, signInWithEmailAndPassword, signInWithPopup,
} from 'firebase/auth';
import { useRef, useState, type FormEvent } from 'react';
import { describeError } from '../lib/errors';
import { firebase, googleSignIn, usingEmulators } from '../lib/firebase';
import { Logo } from './Logo';

// The shortest password Firebase accepts.
const MIN_PASSWORD = 6;

export function SignIn() {
  const email = useRef<HTMLInputElement>(null);
  const password = useRef<HTMLInputElement>(null);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const run = async (action: () => Promise<unknown>) => {
    setError('');
    setNotice('');
    try {
      await action();
    } catch (e) {
      setError(describeError(e));
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const { auth } = firebase();
    const typed = [email.current!.value, password.current!.value] as const;
    setBusy(true);
    await run(async () => {
      if (!creating) {
        await signInWithEmailAndPassword(auth, ...typed);
        return;
      }
      const { user } = await createUserWithEmailAndPassword(auth, ...typed);
      // Until the address is confirmed, signing in with Google on the same address removes the password.
      await sendEmailVerification(user);
    });
    setBusy(false);
  };

  const resetPassword = async () => {
    if (!email.current!.reportValidity()) return;
    const address = email.current!.value;
    setBusy(true);
    await run(async () => {
      await sendPasswordResetEmail(firebase().auth, address);
      setNotice(`If ${address} has an account, a link to set a new password is on its way. Check your spam folder too.`);
    });
    setBusy(false);
  };

  const switchForm = () => {
    setCreating(!creating);
    setError('');
    setNotice('');
  };

  return (
    <main className="splash sign-in">
      <div className="intro">
        <Logo />
        <h1>Assemble your expenses</h1>
        <p>Track every rupee you spend by card, Google Pay or cash, and see where it goes each month.</p>
      </div>
      <form onSubmit={submit}>
        <label className="field">Email
          <input ref={email} type="email" name="email" autoComplete="username" required />
        </label>
        <label className="field">Password
          <input
            ref={password} type="password" name="password" required
            autoComplete={creating ? 'new-password' : 'current-password'}
            minLength={creating ? MIN_PASSWORD : undefined}
            aria-describedby={creating ? 'password-help' : undefined}
          />
        </label>
        {creating && (
          <small id="password-help">
            At least {MIN_PASSWORD} characters. You&apos;ll get an email with a link to confirm your address.
          </small>
        )}
        {error && <p role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
        <button disabled={busy}>{creating ? 'Create account' : 'Sign in'}</button>
        <div className="sign-in-links">
          <button type="button" className="link" disabled={busy} onClick={switchForm}>
            {creating ? 'I already have an account' : 'Create an account'}
          </button>
          {!creating && <button type="button" className="link" disabled={busy} onClick={resetPassword}>Forgot password?</button>}
        </div>
        {usingEmulators && (
          <button
            type="button" className="outline"
            onClick={() => run(() => signInWithCredential(
              firebase().auth,
              GoogleAuthProvider.credential('{"sub":"local-test","email":"test@example.com","email_verified":true}'),
            ))}
          >
            Continue with the local test account
          </button>
        )}
        {googleSignIn && !usingEmulators && (
          <button
            type="button" className="outline"
            onClick={() => run(() => signInWithPopup(firebase().auth, new GoogleAuthProvider()))}
          >
            Continue with Google
          </button>
        )}
      </form>
    </main>
  );
}
