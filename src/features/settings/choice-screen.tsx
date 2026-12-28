import { Text } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useGoBack } from '@/features/navigation/use-go-back';
import { BackHeader } from '@/ui/back-header';
import { RadioRows } from '@/ui/radio-rows';
import { Screen } from '@/ui/screen';
import { ScrollView } from '@/ui/scroll-view';
import { spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

type ChoiceScreenProps<Choice extends string> = {
  // The name of the setting, for screen readers.
  label: string;
  title: string;
  options: readonly { key: Choice; label: string }[];
  // Null until the stored choice has been read.
  chosen: Choice | null;
  onChoose: (choice: Choice) => void;
  // Why the last choice was not kept.
  failure: string | null;
};

// A setting with a few values. A tap applies the value at once, so that the screen itself shows it.
export function ChoiceScreen<Choice extends string>({
  label,
  title,
  options,
  chosen,
  onChoose,
  failure,
}: ChoiceScreenProps<Choice>) {
  const styles = useStyles();
  const goBack = useGoBack('/settings');
  const { t } = useTranslation();
  return (
    <Screen bottomInset>
      <BackHeader backLabel={t('settings.back')} title={title} onBack={goBack} />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <RadioRows
          accessibilityLabel={label}
          options={options}
          selected={chosen}
          onSelect={onChoose}
        />
        {failure !== null && (
          <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.failure}>
            {failure}
          </Text>
        )}
      </ScrollView>
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  scroll: {
    flex: 1,
  },
  content: {
    gap: spacing.xl,
    paddingBottom: spacing.l,
  },
  failure: {
    ...typography.body,
    color: colors.text,
  },
}));
