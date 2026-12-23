import type { MetadataRoute } from 'next';

// The build is plain files, so this has to be written out as one too.
export const dynamic = 'force-static';

/** Lets a browser install the site as an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Expense Tracker',
    short_name: 'Expenses',
    description: 'Track daily expenses by card, Google Pay and cash.',
    start_url: '/',
    display: 'standalone',
    background_color: '#0a0f1e',
    theme_color: '#0a0f1e',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
