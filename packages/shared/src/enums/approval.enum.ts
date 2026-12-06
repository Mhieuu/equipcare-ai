/**
 * Trạng thái approval (Doc04 section 5.7).
 *
 * DRAFT            - proposer đang soan (PATCH draft).
 * SUBMITTED        - submitted cho người duyệt.
 * INFO_REQUESTED   - người duyệt yeu cau thêm thông tin (proposer sửa thanh revision mới).
 * APPROVED         - revision hiện tại được duyệt.
 * REJECTED         - revision hiện tại bị từ choi (proposer có thể revision mới).
 * CANCELLED        - proposer rút approval (terminal).
 */
export const ApprovalStatus = {
  DRAFT: 'DRAFT',
  SUBMITTED: 'SUBMITTED',
  INFO_REQUESTED: 'INFO_REQUESTED',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  CANCELLED: 'CANCELLED',
} as const;
export type ApprovalStatus = (typeof ApprovalStatus)[keyof typeof ApprovalStatus];

/**
 * Approval event type (Doc04 section 5.7 + approval_events.event_type CHECK 0006).
 *
 * SUBMITTED         - revision submitted.
 * DRAFT_UPDATED     - draft còn đang chinh sửa.
 * REVISION_CREATED  - proposer tạo revision mới (khi REJECTED/INFO_REQUESTED).
 * APPROVED          - người duyệt chap nhận.
 * REJECTED          - người duyệt từ choi.
 * INFO_REQUESTED    - người duyệt yeu cau thêm thông tin.
 * CANCELLED         - proposer rút.
 * REVOKED           - admin rollback.
 */
export const ApprovalEventType = {
  SUBMITTED: 'SUBMITTED',
  DRAFT_UPDATED: 'DRAFT_UPDATED',
  REVISION_CREATED: 'REVISION_CREATED',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  INFO_REQUESTED: 'INFO_REQUESTED',
  CANCELLED: 'CANCELLED',
  REVOKED: 'REVOKED',
} as const;
export type ApprovalEventType = (typeof ApprovalEventType)[keyof typeof ApprovalEventType];

/**
 * Cost entry category (Doc04 section 5.6).
 */
export const CostCategory = {
  PART: 'PART',
  LABOR: 'LABOR',
  OTHER: 'OTHER',
} as const;
export type CostCategory = (typeof CostCategory)[keyof typeof CostCategory];

/**
 * Cost direction (Doc04 section 5.6).
 * DEBIT  - ghi tăng chỉ phí.
 * CREDIT - ghi giảm chỉ phí (returns, adjustment -).
 */
export const CostDirection = {
  DEBIT: 'DEBIT',
  CREDIT: 'CREDIT',
} as const;
export type CostDirection = (typeof CostDirection)[keyof typeof CostDirection];
