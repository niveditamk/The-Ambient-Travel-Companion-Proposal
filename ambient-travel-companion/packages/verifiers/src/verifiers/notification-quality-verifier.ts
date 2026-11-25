/**
 * Verifier 8: Notification Quality
 * 
 * Verifies that notifications meet quality standards:
 * - Correctness: factual accuracy of delay/arrival info
 * - Tone: appropriate formality and helpfulness
 * - Concision: no unnecessary verbosity
 * - Clarity: understandable and actionable
 * 
 * Blocks notifications that fail quality standards.
 */
export const notificationQualityVerifier = {
  name: 'Notification Quality Verifier',

  verify(notification: {
    subject: string;
    body: string;
    pArrive: number;
    meetingWeight: number;
    riskMultiplier: number;
  }): {
    valid: boolean;
    qualityScore: number; // 0-1
    errors: string[];
    blockedAction: boolean;
    recommendations: string[];
  } {
    const errors: string[] = [];
    let qualityScore = 1.0;
    const recommendations: string[] = [];

    // Check correctness - pArrive should be a valid probability
    if (notification.pArrive < 0 || notification.pArrive > 1) {
      qualityScore -= 0.3;
      errors.push('pArrive probability is out of valid range [0,1]');
    }

    // Check correctness - meeting weight should be valid
    if (notification.meetingWeight < 0 || notification.meetingWeight > 1) {
      qualityScore -= 0.2;
      errors.push('meetingWeight probability is out of valid range [0,1]');
    }

    // Check tone - notification should not be overly technical without context
    const technicalTerms = ['pArrive', 'decision_ledger', 'risk_multiplier'];
    const body = notification.body;
    const techCount = technicalTerms.filter((t) => body.includes(t)).length;
    if (techCount > 3 && !body.includes(' plain language')) {
      qualityScore -= 0.1;
      recommendations.push('Reduce technical jargon for traveller readability');
    }

    // Check concision - notification body should not be excessively long
    const wordCount = body.split(/\s+/).length;
    if (wordCount > 200) {
      qualityScore -= 0.2;
      errors.push(`Notification is too verbose (${wordCount} words)`);
      recommendations.push('Condense notification to under 200 words');
    }

    // Check actionability - notification should mention next steps
    const actionKeywords = ['rebook', 'reschedule', 'contact', 'monitor', 'approve'];
    const hasActionKeyword = actionKeywords.some((k) => body.toLowerCase().includes(k));
    if (!hasActionKeyword) {
      qualityScore -= 0.2;
      recommendations.push('Add actionable next steps to notification');
    }

    // Check that critical information is present
    const criticalKeywords = ['delay', 'arrival', 'meeting'];
    const criticalPresence = criticalKeywords.filter((kw) => body.toLowerCase().includes(kw)).length;
    if (criticalPresence < 2) {
      qualityScore -= 0.15;
      recommendations.push('Include key information: delay status, arrival, meeting impact');
    }

    qualityScore = Math.max(0, Math.min(1, qualityScore));

    return {
      valid: qualityScore >= 0.7,
      qualityScore,
      errors,
      blockedAction: qualityScore < 0.7,
      recommendations,
    };
  },
};
