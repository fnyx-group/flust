import { useEffect } from 'react';

import { filterStatusChanged } from '@/features/filter/filter-changes';
import { filterBridge } from '@/features/filter/filter-native';
import { useAppFilter } from '@/features/filter/use-app-filter';
import { i18n } from '@/lib/i18n';

// Brings the filter back when flust opens, if it was on and Android stopped it or refused to
// start it at boot. Home read the status before the tunnel was up, so it reads it again after.
// The notification's words go first, so that the start uses them, and again with each change of
// language, so that the starts without flust use them too.
//
// On iOS nothing is brought back: Apple keeps the filter, and flust only reads whether it is still
// there, without ever asking for the authorization (docs/decisions/0057-ios-content-filter.md).
export function useFilterResume() {
  const filter = useAppFilter();

  useEffect(() => filter.start(), [filter]);

  useEffect(() => {
    void filterBridge
      .describe()
      .then(() => filterBridge.resume())
      .then(filterStatusChanged);
    const describe = () => void filterBridge.describe();
    i18n.on('languageChanged', describe);
    return () => i18n.off('languageChanged', describe);
  }, []);
}
