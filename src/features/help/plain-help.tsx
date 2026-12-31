import { Linking, Text } from 'react-native';

import {
  dialUrl,
  helpEntries,
  helpRegionFor,
  type HelpAction,
  type HelpEntry,
} from '@/domain/help-resources';
import { deviceRegion } from '@/features/help/device-region';
import { spokenByHandNumber } from '@/features/help/labels';
import { openHelp } from '@/features/help/open-help';
import { getDeviceLanguage, type Language } from '@/lib/i18n/language';
import de from '@/lib/i18n/locales/de.json';
import en from '@/lib/i18n/locales/en.json';
import es from '@/lib/i18n/locales/es.json';
import fr from '@/lib/i18n/locales/fr.json';
import { Button } from '@/ui/button';
import { Screen } from '@/ui/screen';
import { ScreenTitle } from '@/ui/screen-title';
import { ScrollView } from '@/ui/scroll-view';
import { spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

const TEXTS = { en, fr, es, de };

// The numbers of the phone's country, when the help itself cannot be drawn. The texts come straight
// from their files, without the translations, the dates or the sorting that may be what failed.
export function PlainHelp({ onBack }: { onBack: () => void }) {
  const styles = useStyles();
  const { help } = TEXTS[language()];
  const region = deviceRegion();

  const call = (entry: HelpEntry, action: HelpAction) => {
    // The number stays on its button, to dial by hand.
    void openHelp((url) => Linking.openURL(url), dialUrl(entry, action));
  };

  return (
    <Screen bottomInset>
      <ScrollView contentContainerStyle={styles.content}>
        <ScreenTitle>{help.title}</ScreenTitle>
        {helpEntries(helpRegionFor(region), region).map((entry) => {
          const [action] = entry.actions;
          const { name, detail } = help.entries[entry.id];
          const label = [entry.display, name].join(', ');
          const number = spokenByHandNumber(entry.display, help.starSpoken);
          return action === undefined ? (
            <Text
              key={entry.id}
              accessibilityLabel={[[number, name].join(', '), detail].join('. ')}
              style={styles.byHand}
            >
              {[label, detail].join('. ')}
            </Text>
          ) : (
            <Button
              key={entry.id}
              variant="secondary"
              label={label}
              onPress={() => call(entry, action)}
            />
          );
        })}
      </ScrollView>
      <Button variant="plain" label={help.back} onPress={onBack} />
    </Screen>
  );
}

function language(): Language {
  try {
    return getDeviceLanguage();
  } catch {
    return 'fr';
  }
}

const useStyles = makeStyles(({ colors }) => ({
  content: {
    gap: spacing.m,
    paddingBottom: spacing.xl,
  },
  byHand: {
    ...typography.paragraph,
    color: colors.text,
  },
}));
