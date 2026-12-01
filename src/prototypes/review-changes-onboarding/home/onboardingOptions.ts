import { markRaw, type Component } from 'vue'

import OnboardingDialog from './OnboardingDialog.vue'
import OnboardingHighlight from './OnboardingHighlight.vue'
import OnboardingOptIn from './OnboardingOptIn.vue'
import OnboardingTour from './OnboardingTour.vue'

/** One way to introduce the newly unlocked Review changes module on Home. */
export interface OnboardingOption {
  value: string
  /** Its name in Home's overflow menu. */
  label: string
  /** Rendered on Home; it starts fresh each time it mounts. */
  component: Component
  /** Put Review changes at the top of Home while this option is active. */
  reviewChangesFirst?: boolean
  /** Start with Review changes off: the reader turns it on. */
  reviewChangesOff?: boolean
}

/** The options, in menu order. The first one runs when the reader arrives from their 10th edit. */
export const ONBOARDING_OPTIONS: OnboardingOption[] = [
  {
    value: 'dialog',
    label: 'Onboarding dialog',
    component: markRaw(OnboardingDialog),
    // Closing the dialog shows the module it was about.
    reviewChangesFirst: true,
  },
  {
    value: 'highlight',
    label: 'Scroll and highlight',
    component: markRaw(OnboardingHighlight),
  },
  {
    value: 'tour',
    label: 'Guided tour',
    component: markRaw(OnboardingTour),
  },
  {
    value: 'opt-in',
    label: 'Dot on Home settings',
    component: markRaw(OnboardingOptIn),
    reviewChangesOff: true,
  },
]
