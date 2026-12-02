export const ONBOARDING_TASK_STATUSES = ["PENDING", "IN_PROGRESS", "COMPLETED", "WAIVED"] as const;
type OnboardingTaskStatus = typeof ONBOARDING_TASK_STATUSES[number];

const TRANSITIONS: Record<OnboardingTaskStatus, readonly OnboardingTaskStatus[]> = {
  PENDING: ["IN_PROGRESS", "COMPLETED", "WAIVED"],
  IN_PROGRESS: ["COMPLETED", "WAIVED"],
  COMPLETED: [],
  WAIVED: [],
};

export function canTransitionOnboardingTask(from: string, to: string): boolean {
  return ONBOARDING_TASK_STATUSES.includes(from as OnboardingTaskStatus)
    && ONBOARDING_TASK_STATUSES.includes(to as OnboardingTaskStatus)
    && TRANSITIONS[from as OnboardingTaskStatus].includes(to as OnboardingTaskStatus);
}
