'use client';

import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { useEffect, useState } from 'react';
import { Logo } from '../components/Logo';
import { SignIn } from '../components/SignIn';
import { Tracker } from '../components/Tracker';
import { firebase, isConfigured } from '../lib/firebase';

export default function Home() {
  const [user, setUser] = useState<User | null | undefined>(undefined);

  useEffect(() => (isConfigured ? onAuthStateChanged(firebase().auth, setUser) : undefined), []);

  if (!isConfigured) return <NotConfigured />;
  if (user === undefined) return <main className="splash" aria-busy="true"><Logo /><p>Loading…</p></main>;
  if (user === null) return <SignIn />;
  return <Tracker key={user.uid} uid={user.uid} email={user.email} onSignOut={() => signOut(firebase().auth)} />;
}

function NotConfigured() {
  return (
    <main className="splash">
      <Logo />
      <h1>Connect Firebase</h1>
      <p>
        Copy <code>.env.example</code> to <code>.env.local</code>, fill in the values from your Firebase project,
        then restart the app. The README has the steps.
      </p>
    </main>
  );
}
