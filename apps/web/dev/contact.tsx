/** Development only: every advisor portrait and emblem on one sheet. Open /dev/contact.html under `vite`. */
import { EMBLEMS, type AdvisorProfile } from '@hustings/core';
import { createRoot } from 'react-dom/client';
import { Emblem } from '../src/art/emblems.tsx';
import { Figure, Portrait } from '../src/art/portrait.tsx';
import '../src/styles/tokens.css';
import '../src/styles/base.css';
import '../src/styles/ui.css';

const files = import.meta.glob<AdvisorProfile>('../../../advisors/profiles/*.json', {
  eager: true,
  import: 'default',
});
const all = Object.values(files).sort((a, b) => a.kind.localeCompare(b.kind));
createRoot(document.getElementById('root') as HTMLElement).render(
  <div style={{ padding: 20 }}>
    <div className="row">
      {all.slice(0, 10).map((a) => (
        <div key={a.id} style={{ width: 130 }}>
          <Figure advisor={a} />
        </div>
      ))}
    </div>
    <div className="row" style={{ marginTop: 20 }}>
      {all.map((a) => (
        <figure key={a.id} style={{ width: 104 }}>
          <Portrait advisor={a} size={96} />
          <figcaption className="sm">{a.name}</figcaption>
        </figure>
      ))}
    </div>
    <div className="row" style={{ marginTop: 20, gap: 18 }}>
      {EMBLEMS.map((e) => (
        <figure key={e}>
          <Emblem name={e} size={52} />
          <figcaption className="sm">{e}</figcaption>
        </figure>
      ))}
    </div>
  </div>,
);
