import React from 'react';
import { useApp } from '../ui/AppContext';
import { CramList } from '../ui/cram/CramList';
import { OnTable } from '../ui/look';

/** Practice, Cram: every cram (src/core/cram.ts). */
export default function CramsRoute() {
  return <OnTable><CramList repo={useApp().repo} /></OnTable>;
}
