import React from 'react';
import { OnPaper } from '../ui/look';
import { UpNext } from '../ui/reader/UpNext';

/** Up Next, opened from Now Playing as a sheet over it (the root stack sets it up). */
export default function UpNextRoute() {
  return <OnPaper><UpNext /></OnPaper>;
}
