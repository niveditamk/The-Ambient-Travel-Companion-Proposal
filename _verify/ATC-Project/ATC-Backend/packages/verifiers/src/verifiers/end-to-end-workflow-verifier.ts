/**
 * Verifier 14: End-to-End Workflow
 * 
 * Verifies the complete end-to-end workflow from flight disruption
 * detection through recovery to post-arrival state.
 * Ensures no steps are skipped and all components interact correctly.
 */
export const endToEndWorkflowVerifier = {
  name: 'End-to-End Workflow Verifier',

  verify(workflowState: {
    disruptionDetected: boolean;
    agentsExecuted: boolean;
    decisionMade: boolean;
    recoveryPlanned: boolean;
    recoveryApproved: boolean;
    recoveryExecuted: boolean;
    arrivalVerified: boolean;
  }): {
    valid: boolean;
    stepsCompleted: number;
    totalSteps: number;
    errors: string[];
    blockedAction: boolean;
    workflowComplete: boolean;
  } {
    const errors: string[] = [];
    let valid = true;

    const { disruptionDetected, agentsExecuted, decisionMade, recoveryPlanned, recoveryApproved, recoveryExecuted, arrivalVerified } = workflowState;

    const steps: Array<{ name: string; completed: boolean }> = [
      { name: 'Disruption detected', completed: disruptionDetected },
      { name: 'Agents executed', completed: agentsExecuted },
      { name: 'Decision made', completed: decisionMade },
      { name: 'Recovery planned', completed: recoveryPlanned },
      { name: 'Recovery approved', completed: recoveryApproved },
      { name: 'Recovery executed', completed: recoveryExecuted },
      { name: 'Arrival verified', completed: arrivalVerified },
    ];

    const totalSteps = steps.length;
    let stepsCompleted = 0;

    for (const step of steps) {
      if (step.completed) {
        stepsCompleted++;
      } else {
        errors.push(`Step not completed: ${step.name}`);
        valid = false;
      }
    }

    const workflowComplete = stepsCompleted === totalSteps && valid;

    return {
      valid,
      stepsCompleted,
      totalSteps,
      errors,
      blockedAction: valid === false,
      workflowComplete,
    };
  },
};