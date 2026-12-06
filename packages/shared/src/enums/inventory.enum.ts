/**
 * Loại giao dich kho (Doc04 section 5.6 + 0007_inventory CHECK).
 *
 * ISSUE         - lính kiện xuất kho cho WO (giảm on_hand).
 * RETURN        - lính kiện trả lại kho từ WO (tăng on_hand). Phải gắn original_stock_tx_id.
 * RECEIPT       - nhap kho (tăng on_hand).
 * ADJUSTMENT    - dieu chinh thu công (tăng/giảm on_hand, cần reason).
 * TRANSFER_IN   - nhận chuyển kho nói bỏ (tăng on_hand).
 * TRANSFER_OUT  - xuất chuyển kho nói bỏ (giảm on_hand).
 */
export const StockTransactionType = {
  RECEIPT: 'RECEIPT',
  ISSUE: 'ISSUE',
  RETURN: 'RETURN',
  ADJUSTMENT: 'ADJUSTMENT',
  TRANSFER_OUT: 'TRANSFER_OUT',
  TRANSFER_IN: 'TRANSFER_IN',
} as const;
export type StockTransactionType = (typeof StockTransactionType)[keyof typeof StockTransactionType];

/**
 * Movement type có anh huong tăng on_hand (cho aggregation).
 */
export const STOCK_INBOUND: StockTransactionType[] = [
  StockTransactionType.RECEIPT,
  StockTransactionType.RETURN,
  StockTransactionType.TRANSFER_IN,
];
export const STOCK_OUTBOUND: StockTransactionType[] = [
  StockTransactionType.ISSUE,
  StockTransactionType.TRANSFER_OUT,
];
