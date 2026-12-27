import { memo, useCallback, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useGoBack } from '@/features/navigation/use-go-back';
import { LIST_LICENSES } from '@/features/settings/list-licenses';
import { THIRD_PARTY_LIBRARIES } from '@/features/settings/third-party-licenses';
import { BackHeader } from '@/ui/back-header';
import { LicenseIcon, MinusIcon, PlusIcon } from '@/ui/icons';
import { Screen } from '@/ui/screen';
import { SectionList } from '@/ui/scroll-view';
import { SegmentedControl } from '@/ui/segmented-control';
import { pressedOpacity, sizes, spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';
import { useLargeText } from '@/ui/use-large-text';

type Entry = {
  readonly key: string;
  readonly name: string;
  readonly version: string | null;
  readonly license: string;
  readonly text: string;
};

type Kind = 'libraries' | 'lists';

type Section = { readonly key: Kind; readonly data: readonly Entry[] };

// Android ships every list, the iPhone only the names its filter adds, from the sources marked so.
const LISTS: readonly Entry[] = LIST_LICENSES.filter((entry) =>
  Platform.OS === 'ios' ? entry.iphone : Platform.OS === 'android',
).map((entry) => ({
  key: `list:${entry.source}`,
  name: entry.name,
  version: null,
  license: entry.license,
  text: entry.text,
}));

const LIBRARIES: readonly Entry[] = THIRD_PARTY_LIBRARIES.map((library) => ({
  key: `library:${library.name}@${library.version}`,
  ...library,
}));

// The licenses of what flust ships: the sources of the filter's lists, which MIT asks to ship
// with them (docs/decisions/0039-filter-lists-and-licenses.md), and the libraries of the app,
// each platform's own (docs/decisions/0043-third-party-licenses.md). The Android filter carries
// the lists, the iPhone filter the names it adds (docs/decisions/0057-ios-content-filter.md).
// Each row opens its text, since a few hundred texts in full would make a list nobody can scroll.
export function LicensesScreen() {
  const styles = useStyles();
  const goBack = useGoBack('/about');
  const { t } = useTranslation();
  const [shown, setShown] = useState<Kind>(LISTS.length > 0 ? 'lists' : 'libraries');
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
  const toggle = useCallback((key: string) => {
    setOpen((current) => {
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  }, []);

  const sections: readonly Section[] = [
    { key: shown, data: shown === 'lists' ? LISTS : LIBRARIES },
  ];

  return (
    <Screen bottomInset>
      <BackHeader
        backLabel={t('licenses.back')}
        title={t('licenses.title')}
        intro
        onBack={goBack}
      />
      <SectionList<Entry, Section>
        sections={sections}
        keyExtractor={(entry) => entry.key}
        stickySectionHeadersEnabled={false}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <View style={styles.header}>
            <Text style={styles.intro}>{t('licenses.intro')}</Text>
            {LISTS.length > 0 && (
              <SegmentedControl<Kind>
                accessibilityLabel={t('licenses.title')}
                options={[
                  { key: 'libraries', label: t('licenses.libraries') },
                  { key: 'lists', label: t('licenses.lists') },
                ]}
                selected={shown}
                onSelect={setShown}
              />
            )}
          </View>
        }
        renderItem={({ item }) => (
          <LicenseRow entry={item} open={open.has(item.key)} onToggle={toggle} />
        )}
      />
    </Screen>
  );
}

type LicenseRowProps = { entry: Entry; open: boolean; onToggle: (key: string) => void };

const LicenseRow = memo(function LicenseRow({ entry, open, onToggle }: LicenseRowProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  const details =
    entry.version === null
      ? entry.license
      : t('licenses.details', { version: entry.version, license: entry.license });
  const Icon = open ? MinusIcon : PlusIcon;
  const sign = <Icon color={colors.textSecondary} size={sizes.hintIcon} />;
  // A name is one long word: with large text, it takes the whole line.
  const large = useLargeText();
  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('licenses.rowLabel', { name: entry.name, details })}
        accessibilityHint={t(open ? 'licenses.hideText' : 'licenses.showText')}
        accessibilityState={{ expanded: open }}
        onPress={() => onToggle(entry.key)}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        {!large && <LicenseIcon color={colors.text} />}
        <View style={styles.identity}>
          <Text style={styles.name}>{entry.name}</Text>
          <View style={styles.detailsLine}>
            <Text style={styles.details}>{details}</Text>
            {large && sign}
          </View>
        </View>
        {!large && sign}
      </Pressable>
      {open && (
        <Text selectable style={styles.text}>
          {entry.text.trim()}
        </Text>
      )}
    </View>
  );
});

const useStyles = makeStyles(({ colors }) => ({
  content: {
    paddingBottom: spacing.xl,
  },
  intro: {
    ...typography.paragraph,
    color: colors.textSecondary,
  },
  // Its line is the one above the first row.
  header: {
    gap: spacing.xl,
    paddingBottom: spacing.xl,
    borderBottomWidth: 1,
    borderColor: colors.separator,
  },
  card: {
    borderBottomWidth: 1,
    borderColor: colors.separator,
  },
  row: {
    minHeight: sizes.row,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.rowGap,
    paddingVertical: spacing.rowVertical,
  },
  pressed: {
    opacity: pressedOpacity,
  },
  identity: {
    flex: 1,
  },
  name: {
    ...typography.row,
    color: colors.text,
  },
  detailsLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.rowGap,
  },
  details: {
    ...typography.detail,
    flex: 1,
    color: colors.textSecondary,
  },
  text: {
    ...typography.caption,
    color: colors.textSecondary,
    paddingBottom: spacing.card,
  },
}));
