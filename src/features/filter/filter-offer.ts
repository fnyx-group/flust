import { Platform } from 'react-native';

// What each platform's filter is and does, in one place, so that the screens do not ask which
// platform they run on. What depends on the Android filter's own state, such as Strict YouTube,
// comes from its status instead (domain/filter-state.ts, vpnStatus).
const VPN = {
  // Google Play's disclosure, shown before Android's VPN dialog
  // (docs/decisions/0042-filter-onboarding-and-disclosure.md).
  disclosure: { text: ['filter.disclosure.text'], accept: 'filter.disclosure.accept' },
  on: 'filter.status.on',
  notes: ['filter.blocks'],
  // Behind "Learn more".
  more: [
    'filter.safeSearch',
    'filter.profiles',
    'filter.chrome',
    'filter.resolvers',
    'filter.resolversKeep',
  ],
  onboarding: {
    title: 'onboarding.filter.title',
    subtitle: 'onboarding.filter.subtitle',
    // The subtitle already says what it blocks.
    text: ['filter.safeSearch', 'filter.profiles', 'filter.disclosure.text'],
  },
  // The filter stays on, so that erasing is no way around its delay. The icon of the discreet mode
  // stays too (docs/decisions/0060-discreet-mode.md).
  erase: { what: 'erase.stays', confirm: 'erase.confirm.message' },
} as const;

// The wording of docs/decisions/0057-ios-content-filter.md. The disclosure says that private
// browsing is disabled in Safari, which the person must read before each turning on.
const SCREEN_TIME = {
  disclosure: {
    text: ['filter.screenTime.what', 'filter.screenTime.privacy', 'filter.screenTime.dialog'],
    accept: 'filter.screenTime.accept',
  },
  // Not that it protects: flust knows its access and what the store holds, and Apple does not
  // promise that the store governs the phone.
  on: 'filter.screenTime.on',
  // What still gets through is said without a tap.
  notes: ['filter.screenTime.what', 'filter.screenTime.limits'],
  more: [
    'filter.screenTime.removal',
    'filter.screenTime.privacy',
    // The other switch of the iPhone (features/kept-apps).
    'keptApps.delay',
    'keptApps.settings',
  ],
  onboarding: {
    title: 'filter.screenTime.onboardingTitle',
    subtitle: 'filter.screenTime.onboardingSubtitle',
    text: ['filter.screenTime.what', 'filter.screenTime.privacy', 'filter.screenTime.dialog'],
  },
  // Erasing everything turns it off too.
  erase: { what: 'erase.filter', confirm: 'erase.confirm.messageFilter' },
} as const;

export function filterOffer() {
  return Platform.OS === 'ios' ? SCREEN_TIME : VPN;
}
