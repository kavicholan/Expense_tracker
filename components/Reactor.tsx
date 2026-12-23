import { IndianRupee } from 'lucide-react';

/** A glowing energy core with a rupee at its centre. Drawn for this app, and only decoration. */
export function Reactor() {
  return (
    <svg className="reactor" viewBox="0 0 200 200" fill="none" aria-hidden="true">
      <defs>
        <radialGradient id="reactor-core">
          <stop offset="0.45" stopColor="#fbfeff" />
          <stop className="reactor-mid" offset="0.75" />
          <stop className="reactor-deep" offset="1" />
        </radialGradient>
      </defs>
      <circle className="reactor-ticks" cx="100" cy="100" r="95" pathLength="120" strokeDasharray="1 2" strokeWidth="5" />
      <circle cx="100" cy="100" r="71" stroke="#071426" strokeOpacity="0.75" strokeWidth="34" />
      <circle className="reactor-cells" cx="100" cy="100" r="71" pathLength="100" strokeDasharray="7.4 2.6" strokeWidth="18" />
      <circle className="reactor-ring" cx="100" cy="100" r="86" strokeWidth="2" />
      <circle className="reactor-rim" cx="100" cy="100" r="55" strokeWidth="2" />
      <circle cx="100" cy="100" r="44" fill="url(#reactor-core)" />
      <IndianRupee x="74" y="74" width="52" height="52" color="#0a2540" strokeWidth="2.6" />
    </svg>
  );
}
