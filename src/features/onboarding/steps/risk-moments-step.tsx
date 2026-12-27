import { useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';

import { toggleRiskMoment } from '@/domain/onboarding';
import { RISK_MOMENT_IDS } from '@/domain/presets';
import { riskMomentLabel } from '@/features/shared/preset-labels';
import { drawingSize } from '@/features/onboarding/drawing-size';
import { StepLayout } from '@/features/onboarding/step-layout';
import type { StepProps } from '@/features/onboarding/step-props';
import { ChipList } from '@/ui/chip-list';
import { PaleGround } from '@/ui/theme-context';
import { useLargeText } from '@/ui/use-large-text';
import { StillWave } from '@/ui/wave-drawing';

const WAVE = { most: 125, least: 48 } as const;
const WAVE_LINES = 32;

type RiskMomentsStepProps = Pick<
  StepProps,
  'answers' | 'onChange' | 'progress' | 'onBack' | 'onContinue'
>;

export function RiskMomentsStep({
  answers,
  onChange,
  progress,
  onBack,
  onContinue,
}: RiskMomentsStepProps) {
  const { t } = useTranslation();
  const { height } = useWindowDimensions();
  const wave = drawingSize(WAVE, height, useLargeText());
  return (
    <PaleGround>
      <StepLayout
        band={wave === null ? null : <StillWave height={wave} lines={WAVE_LINES} />}
        progress={progress}
        title={t('onboarding.riskMoments.title')}
        onBack={onBack}
        action={{ label: t('onboarding.continue'), onPress: onContinue }}
      >
        <ChipList
          items={RISK_MOMENT_IDS.map((id) => ({
            key: id,
            label: riskMomentLabel(t, id),
            selected: answers.riskMoments.includes(id),
          }))}
          onToggle={(id) =>
            onChange({ ...answers, riskMoments: toggleRiskMoment(answers.riskMoments, id) })
          }
        />
      </StepLayout>
    </PaleGround>
  );
}
