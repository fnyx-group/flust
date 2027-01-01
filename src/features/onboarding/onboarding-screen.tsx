import {
  nextStep,
  previousStep,
  shownStep,
  stepProgress,
  type OnboardingStep,
} from '@/domain/onboarding';
import { useAppFilter } from '@/features/filter/use-app-filter';
import type { StepProps } from '@/features/onboarding/step-props';
import { FilterStep } from '@/features/onboarding/steps/filter-step';
import { PlanStep } from '@/features/onboarding/steps/plan-step';
import { ReasonsStep } from '@/features/onboarding/steps/reasons-step';
import { RiskMomentsStep } from '@/features/onboarding/steps/risk-moments-step';
import { StartStep } from '@/features/onboarding/steps/start-step';
import { WelcomeStep } from '@/features/onboarding/steps/welcome-step';
import { useOnboardingDraft } from '@/features/onboarding/use-onboarding-draft';
import { InPlace } from '@/ui/in-place';
import { useIgnoreLateTaps } from '@/ui/late-taps';

// The stored step is the only navigation state: one route shows it, so a relaunch resumes on
// it, and going back works the same whether or not the earlier steps were shown in this session.
// The buttons of every step are at the same place, so a double tap would answer two of them.
export function OnboardingScreen() {
  return (
    <InPlace>
      <Steps />
    </InPlace>
  );
}

function Steps() {
  const { draft, latest, change, type, flush } = useOnboardingDraft();
  const { answers } = draft;
  const hasFilter = useAppFilter().status().available;
  const step = shownStep(draft.step, hasFilter);
  useIgnoreLateTaps(step);

  function goTo(target: OnboardingStep | null) {
    if (target !== null) change((from) => ({ ...from, step: target }));
  }

  if (step === 'welcome') return <WelcomeStep onStart={() => goTo(nextStep(step, hasFilter))} />;

  const props: StepProps = {
    answers,
    latestAnswers: () => latest().answers,
    progress: stepProgress(step, hasFilter),
    onChange: (next) => change((from) => ({ ...from, answers: next(from.answers) })),
    onType: (next) => type((from) => ({ ...from, answers: next(from.answers) })),
    onTypingEnd: flush,
    onBack: () => goTo(previousStep(step, hasFilter)),
    onContinue: () => goTo(nextStep(step, hasFilter)),
  };

  switch (step) {
    case 'reasons':
      return <ReasonsStep {...props} />;
    case 'risk-moments':
      return <RiskMomentsStep {...props} />;
    case 'plan':
      return <PlanStep {...props} />;
    case 'filter':
      return <FilterStep {...props} />;
    case 'start':
      return <StartStep {...props} />;
  }
}
