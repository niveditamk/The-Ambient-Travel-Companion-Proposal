export { 
  ApprovalResponse, 
  ApprovalStatus, 
  QuorumConfig, 
  ApprovalRecord, 
  ApprovalRequest, 
  ApprovalResponseRecord, 
  checkQuorum, 
  getQuorumStatus, 
  createApprovalRequest, 
  addResponse, 
  processTimeout, 
  validateApprovalForAction, 
  executeApprovedAction, 
  rejectApproval, 
  isExpired, 
  getEligibleVoters, 
  completeApprovalWorkflow 
} from './approval-quorum.ts';