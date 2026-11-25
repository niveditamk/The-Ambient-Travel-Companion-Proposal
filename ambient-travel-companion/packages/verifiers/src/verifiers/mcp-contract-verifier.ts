/**
 * Verifier 1: MCP Contract Verification
 * 
 * Verifies that MCP tool responses conform to their defined schemas.
 * Checks for required fields, type correctness, and data validity.
 * Blocks unsafe or invalid actions from external providers.
 */
export const mcpContractVerifier = {
  name: 'MCP Contract Verifier',

  verify(response: any, toolSchema: any): { valid: boolean; errors: string[]; blockedAction: boolean } {
    const errors: string[] = [];
    let valid = true;
    let blockedAction = false;

    if (!response) {
      errors.push('Response is null or undefined');
      valid = false;
      return { valid, errors, blockedAction: true };
    }

    if (!response.success) {
      errors.push('MCP request failed: ' + (response.error?.message || 'Unknown error'));
      valid = false;
      return { valid, errors, blockedAction: true };
    }

    // Schema validation
    if (toolSchema && response.data) {
      const parseResult = toolSchema.safeParse(response.data);
      if (!parseResult.success) {
        valid = false;
        parseResult.error.errors.forEach((err: any) => {
          errors.push(`Schema violation at ${err.path.join('.')}: ${err.message}`);
        });
      }
    }

    // Check for required fields based on tool type
    if (response.data) {
      const data = response.data;

      // Example: flight status must have currentStatus
      if (data.currentStatus === undefined) {
        errors.push('Missing required field: currentStatus');
        valid = false;
      }

      // Example: booking confirmation must not be fabricated
      if (data.bookingConfirmed && !data.confirmationNumber) {
        errors.push('Blocked: Booking confirmed without external confirmation number');
        valid = false;
        blockedAction = true;
      }
    }

    return { valid, errors, blockedAction: valid === false };
  },
};