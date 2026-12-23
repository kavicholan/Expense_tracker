'use client';

import {
  GoogleAuthProvider, onAuthStateChanged, signInWithCredential, signInWithPopup, signOut, type User,
} from 'firebase/auth';
import { useEffect, useState } from 'react';
import { Reactor } from '../components/Reactor';
import { Tracker } from '../components/Tracker';
import { describeError } from '../lib/errors';
import { firebase, isConfigured, usingEmulators } from '../lib/firebase';

export default function Home() {
  const [user, setUser] = useState<User | null | undefined>(undefined);

  useEffect(() => (isConfigured ? onAuthStateChanged(firebase().auth, setUser) : undefined), []);

  if (!isConfigured) return <NotConfigured />;
  if (user === undefined) return <main className="splash" aria-busy="true"><Reactor /><p>Loading…</p></main>;
  if (user === null) return <SignIn />;
  return <Tracker key={user.uid} uid={user.uid} email={user.email} onSignOut={() => signOut(firebase().auth)} />;
}

function SignIn() {
  const [error, setError] = useState('');

  const run = async (signIn: () => Promise<unknown>) => {
    setError('');
    try {
      await signIn();
    } catch (e) {
      setError(describeError(e));
    }
  };

  return (
    <main className="splash">
      <Reactor />
      <h1>Assemble your expenses</h1>
      <p>Write <q>CC 450 groceries, GPay 120 auto, Cash 60 tea</q> and your totals, categories and monthly report are ready.</p>
      <div>
        {usingEmulators ? (
          <button
            onClick={() => run(() => signInWithCredential(
              firebase().auth,
              GoogleAuthProvider.credential('{"sub":"local-test","email":"test@example.com","email_verified":true}'),
            ))}
          >
            Continue with the local test account
          </button>
        ) : (
          <button onClick={() => run(() => signInWithPopup(firebase().auth, new GoogleAuthProvider()))}>
            Continue with Google
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
    </main>
  );
}

function NotConfigured() {
  return (
    <main className="splash">
      <Reactor />
      <h1>Connect Firebase</h1>
      <p>
        Copy <code>.env.example</code> to <code>.env.local</code>, fill in the values from your Firebase project,
        then restart the app. The README has the steps.
      </p>
    </main>
  );
}
