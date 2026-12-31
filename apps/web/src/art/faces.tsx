import { Figure } from './portrait.tsx';

const FACES = (
  [
    'evidence-auditor',
    'skeptical-cfo',
    'systems-thinker',
    'customer-advocate',
    'principal-architect',
  ] as const
).map((id, i) => ({
  id,
  kind: 'archetype' as const,
  visual: {
    emblem: 'bell' as const,
    tone: (['sand', 'brass', 'sage', 'copper', 'slate'] as const)[i] ?? 'sand',
    monogram: 'A',
  },
}));

/** Five of the invented specialists, as decoration. */
export const Faces = () => (
  <div className="faces" aria-hidden="true">
    {FACES.map((f) => (
      <Figure key={f.id} advisor={f} />
    ))}
  </div>
);
