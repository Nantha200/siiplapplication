import React from 'react';
import { Screen, DocumentView } from '../components';
import { LEGAL } from '../content/legal';
import type { RootScreenProps } from '../types/navigation';

export function LegalScreen({ route }: RootScreenProps<'Legal'>) {
  return (
    <Screen>
      <DocumentView doc={LEGAL[route.params.doc]} />
    </Screen>
  );
}
