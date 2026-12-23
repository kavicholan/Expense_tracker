const TOP = 'M58 8h134l-20 26H38z';
const MIDDLE = 'M40 48h89l-6 19-7 7H20z';
const BOLT = 'M138 39h28l-6 27-10 21-18 20-28 13H86l42 32-20 4 52 44-96-33 21-6-61-42 18-25h56l18-7 12-13 6-17z';

/**
 * A rupee assembled from armour plates, with a lightning bolt for its leg.
 * Drawn for this app, and only decoration. The colours come from the theme.
 */
export function Logo() {
  return (
    <svg className="logo" viewBox="0 0 208 208" fill="none" aria-hidden="true">
      <g className="logo-top">
        <path className="logo-plate" d={TOP} />
        <path className="logo-plate-edge" d="M48 21h134l-10 13H38z" />
        <path className="logo-flash" d={TOP} />
      </g>
      <g className="logo-middle">
        <path className="logo-plate" d={MIDDLE} />
        <path className="logo-plate-edge" d="M30 61h95l-2 6-7 7H20z" />
        <path className="logo-flash" d={MIDDLE} />
      </g>
      <g className="logo-bolt">
        <path className="logo-light" d={BOLT} />
        <path className="logo-light-edge" d="M166 39l-6 27-10 21-18 20-28 13H86l42 32-20 4 52 44-62-44 18-9-54-40h39l23-10 17-17 8-20 3-21z" />
        <path className="logo-flash" d={BOLT} />
        <path className="logo-spark" d={BOLT} pathLength="100" />
      </g>
    </svg>
  );
}
