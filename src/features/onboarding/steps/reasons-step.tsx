import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { CUSTOM_TEXT_MAX_LENGTH, parseCustomText } from '@/domain/custom-text';
import { customReason, setCustomReason, toggleReason } from '@/domain/onboarding';
import { REASON_IDS } from '@/domain/presets';
import { reasonLabel } from '@/features/shared/preset-labels';
import { REASON_ICONS } from '@/features/shared/reason-icons';
import { StepLayout } from '@/features/onboarding/step-layout';
import type { StepProps } from '@/features/onboarding/step-props';
import { CheckList } from '@/ui/check-list';
import { PlusIcon } from '@/ui/icons';
import { TextField } from '@/ui/text-field';

export function ReasonsStep({
  answers,
  onChange,
  onType,
  onTypingEnd,
  progress,
  onBack,
  onContinue,
}: StepProps) {
  const { t } = useTranslation();
  const [text, setText] = useState(() => customReason(answers.reasons) ?? '');
  const selected = answers.reasons.flatMap((reason) =>
    reason.kind === 'preset' ? [reason.id] : [],
  );

  function changeText(value: string) {
    setText(value);
    const parsed = parseCustomText(value);
    onType({
      ...answers,
      reasons: setCustomReason(answers.reasons, parsed.ok ? parsed.value : null),
    });
  }

  return (
    <StepLayout
      progress={progress}
      title={t('onboarding.reasons.title')}
      subtitle={t('onboarding.reasons.subtitle')}
      onBack={onBack}
      action={{ label: t('onboarding.continue'), onPress: onContinue }}
    >
      <CheckList
        items={REASON_IDS.map((id) => ({
          key: id,
          label: reasonLabel(t, id),
          icon: REASON_ICONS[id],
          selected: selected.includes(id),
        }))}
        onToggle={(id) => onChange({ ...answers, reasons: toggleReason(answers.reasons, id) })}
      />
      <TextField
        icon={PlusIcon}
        accessibilityLabel={t('onboarding.reasons.custom')}
        placeholder={t('onboarding.reasons.custom')}
        value={text}
        maxLength={CUSTOM_TEXT_MAX_LENGTH}
        onChangeText={changeText}
        onBlur={onTypingEnd}
        multiline
        submitBehavior="blurAndSubmit"
        returnKeyType="done"
      />
    </StepLayout>
  );
}
