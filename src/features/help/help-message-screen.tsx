import { useState, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';

import { HelpInPlace } from '@/features/help/help-in-place';
import { PhoneIcon } from '@/ui/icons';
import { useIgnoreLateTaps } from '@/ui/late-taps';
import { MessageScreen } from '@/ui/message-screen';
import { TagButton } from '@/ui/tag';

type HelpMessageScreenProps = Omit<ComponentProps<typeof MessageScreen>, 'corner'> & {
  // Told before the help opens, for a screen that something slow could still replace.
  onHelp?: () => void;
  inView?: boolean;
};

// A message of flust failing, with the help numbers within reach: someone may have opened flust
// because they needed them. The button is at the top, away from the ones that erase or try again,
// whose places are counted on (reset-screen.tsx, retry-screen.tsx).
export function HelpMessageScreen({ onHelp, inView, ...message }: HelpMessageScreenProps) {
  const { t } = useTranslation();
  const [helping, setHelping] = useState(false);
  useIgnoreLateTaps(helping);

  if (helping) return <HelpInPlace inView={inView} onBack={() => setHelping(false)} />;
  return (
    <MessageScreen
      {...message}
      corner={
        <TagButton
          icon={PhoneIcon}
          label={t('help.title')}
          accessibilityHint={t('help.openHint')}
          onPress={() => {
            onHelp?.();
            setHelping(true);
          }}
        />
      }
    />
  );
}
