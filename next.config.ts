import type { NextConfig } from 'next';

const config: NextConfig = {
  // Everything runs in the browser, so the build is plain files for Firebase Hosting.
  output: 'export',
  // Stops "next dev" from writing an AGENTS.md file into the project.
  agentRules: false,
  experimental: { agentUpgrade: false },
  // The badge covers the buttons under the message box on a phone.
  devIndicators: false,
};

export default config;
