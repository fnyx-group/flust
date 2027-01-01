import type { OnboardingAnswers, StepProgress } from '@/domain/onboarding';

// Given the latest answers, which may not be drawn yet: two taps can come before the first one is.
export type ChangeAnswers = (answers: OnboardingAnswers) => OnboardingAnswers;

export type StepProps = {
  answers: OnboardingAnswers;
  // For a handler that saves them: the last choice may not be drawn yet.
  latestAnswers: () => OnboardingAnswers;
  progress: StepProgress;
  // Saved at once.
  onChange: (change: ChangeAnswers) => void;
  // Saved once typing pauses, or when onTypingEnd is called.
  onType: (change: ChangeAnswers) => void;
  onTypingEnd: () => void;
  onBack: () => void;
  onContinue: () => void;
};
