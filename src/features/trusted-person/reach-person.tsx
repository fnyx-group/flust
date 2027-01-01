import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { TrustedPerson } from '@/domain/trusted-person';
import { HelpFailure, OtherActionRow, PersonActionRow } from '@/features/help/help-row';
import { useReachPerson } from '@/features/trusted-person/use-reach-person';
import { RowGroup } from '@/ui/row-group';
import { SectionLabel } from '@/ui/section-label';
import { spacing } from '@/ui/theme';

// The trusted person in the help: a message, or a call.
export function ReachPerson({ person }: { person: TrustedPerson }) {
  const { t } = useTranslation();
  const { failure, write, call } = useReachPerson(person);
  const { name } = person;
  return (
    <View style={styles.section}>
      <SectionLabel>{t('trustedPerson.title')}</SectionLabel>
      <RowGroup>
        <View>
          <PersonActionRow
            name={t('trustedPerson.write', { name })}
            detail={t('trustedPerson.writeDetail')}
            action="text"
            accessibilityHint={t('trustedPerson.writeHint')}
            onPress={write}
          />
          <OtherActionRow
            label={t('trustedPerson.call', { name })}
            accessibilityLabel={t('trustedPerson.callSpoken', { name })}
            accessibilityHint={t('trustedPerson.callHint')}
            onPress={call}
          />
          {failure !== null && <HelpFailure message={failure} />}
        </View>
      </RowGroup>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.m,
  },
});
