import React from 'react';
import { useApp } from '../ui/AppContext';
import { OnTable } from '../ui/look';
import { Tags } from '../ui/Tags';

/** Browse's Tags page: every tag in use, to browse, rename or delete, and Clear unused tags. */
export default function TagsRoute() {
  const { repo, undo } = useApp();
  return <OnTable><Tags repo={repo} undo={undo} /></OnTable>;
}
