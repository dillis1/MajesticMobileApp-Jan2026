/**
 * Onboarding Screen Content
 * Static text content for each onboarding screen
 */

export interface OnboardingScreenContent {
  headline: string;
  body: string;
}

export const ONBOARDING_SCREENS: OnboardingScreenContent[] = [
  {
    headline: 'Welcome to Majestic',
    body: `Majestic brings together your sleep, stress, activity, sickness signals, pace of aging, personal and family health history, symptoms, and lab data into one coherent view of your health.

Instead of isolated metrics, you see how everything connects—and what actually matters most for reducing risk and improving long-term health.`,
  },
  {
    headline: 'Readiness & Sleep',
    body: `Readiness shows how prepared your body is for physical and mental effort today—based on how well you actually recovered overnight, not just how long you slept.

Sleep looks beyond duration. Majestic evaluates sleep quality, recovery patterns, and overnight heart rate behavior to understand how effectively your body restored itself.

Together, they help you decide whether to push, stay steady, or prioritize recovery—with clarity instead of guesswork.`,
  },
  {
    headline: 'Stress & Training Load',
    body: `Stress reflects how your body responds to internal and external demands during rest, capturing both mental and physical stressors.

Training Load tracks how intense your workouts have been over the past week and month, helping you balance effort and recovery before strain builds up over time.`,
  },
  {
    headline: 'Aging & Early Warning',
    body: `These signals look beyond daily performance.

Majestic Age estimates how your body is aging biologically—not just how old you are—by analyzing long-term patterns in fitness, heart rate variability, and recovery. It helps you see whether your habits are slowing aging or quietly accelerating it.

Early Warning watches for subtle changes in your body that can signal early illness. By comparing today's vitals to your personal baseline, it often surfaces issues before symptoms are obvious.`,
  },
  {
    headline: 'Labs & Longevity Blueprint',
    body: `Majestic brings your lab tests into the bigger picture of your health.

Upload any lab result to get deep, system-level insights—cardiovascular, metabolic, digestive, and more—interpreted alongside your lifestyle, symptoms, and family history. Instead of isolated numbers, you see what matters and why.

The Longevity Blueprint then helps you look ahead. It identifies your highest long-term health risks and shows which lab tests and focus areas would most effectively reduce those risks over time.`,
  },
];

// Background opacity for each screen (decreasing)
export const SCREEN_OPACITIES = [1.0, 0.95, 0.90, 0.85, 0.80];
