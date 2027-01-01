import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { TrustedPerson } from '@/domain/trusted-person';
import { HelpFailure } from '@/features/help/help-row';
import { useReachPerson } from '@/features/trusted-person/use-reach-person';
import { Button } from '@/ui/button';
import { MessageIcon } from '@/ui/icons';
import { spacing } from '@/ui/theme';

// The message alone, in one line, for the urge screen. The help has the call too (reach-person.tsx).
// It can come a moment after the rest, and holds back no other button of that screen.
export function WriteToPerson({ person }: { person: TrustedPerson }) {
  const { t } = useTranslation();
  const { failure, write } = useReachPerson(person);
  return (
    <View style={styles.person}>
      <Button
        variant="pill"
        icon={MessageIcon}
        comesAlone
        label={t('trustedPerson.write', { name: person.name })}
        accessibilityHint={t('trustedPerson.writeHint')}
        onPress={write}
      />
      {failure !== null && <HelpFailure message={failure} />}
    </View>
  );
}

const styles = StyleSheet.create({
  // Clear of the button over it, whose touch target goes past its line.
  person: {
    gap: spacing.s,
    marginTop: spacing.xs,
  },
});
