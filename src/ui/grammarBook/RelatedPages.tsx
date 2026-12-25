import React from 'react';
import { Group, Section } from '../kit';
import { PageRow } from './BookRow';

/** The other pages worth reading with this one, each with what it covers. Nothing with none. */
export function RelatedPages({ pages }: { pages: readonly { id: string; name: string; note: string }[] }) {
  if (!pages.length) return null;
  return (
    <Section title="Related pages">
      <Group>
        {pages.map((p, i) => <PageRow key={p.id} id={p.id} name={p.name} note={p.note} first={i === 0} />)}
      </Group>
    </Section>
  );
}
