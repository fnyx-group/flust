import { useTranslation } from 'react-i18next';

import { HelpView } from '@/features/help/help-view';
import { useGoBack } from '@/features/navigation/use-go-back';
import { useRouter } from '@/features/navigation/use-router';
import { useStorage } from '@/features/storage/storage-context';
import { ReachPerson } from '@/features/trusted-person/reach-person';
import { useTrustedPerson } from '@/features/trusted-person/use-trusted-person';
import { Button } from '@/ui/button';
import { useIgnoreLateTaps } from '@/ui/late-taps';

// The help inside flust, once it is unlocked: the only one that shows the trusted person. The
// numbers never wait for storage, and show alone when it cannot be read.
export function HelpScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const goBack = useGoBack('/settings');
  const { state } = useTrustedPerson(useStorage().trustedPerson);
  const stored = state.status === 'ready' ? state.person : null;
  const person = stored === 'unreadable' ? null : stored;
  // The person comes a moment after the numbers, which move down under a finger.
  useIgnoreLateTaps(person !== null);

  return (
    <HelpView
      onBack={goBack}
      person={person !== null && <ReachPerson person={person} />}
      offer={
        state.status === 'ready' &&
        person === null && (
          <Button
            variant="plain"
            label={t('trustedPerson.offer')}
            onPress={() => router.push('/trusted-person')}
          />
        )
      }
    />
  );
}
