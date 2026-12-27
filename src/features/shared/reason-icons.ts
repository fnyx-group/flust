import type { ReasonId } from '@/domain/presets';
import {
  ConfidenceIcon,
  EnergyIcon,
  FocusIcon,
  LovedOnesIcon,
  RelationshipIcon,
  SelfEsteemIcon,
  SleepIcon,
  type Icon,
} from '@/ui/icons';

// Decoration, beside the name of each reason that flust suggests.
export const REASON_ICONS: Readonly<Record<ReasonId, Icon>> = {
  'loved-ones': LovedOnesIcon,
  energy: EnergyIcon,
  'self-esteem': SelfEsteemIcon,
  sleep: SleepIcon,
  focus: FocusIcon,
  relationship: RelationshipIcon,
  confidence: ConfidenceIcon,
};
