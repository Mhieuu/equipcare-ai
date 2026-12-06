/**
 * @equipcare/backend-core — domain core (KHÔNG chứa HTTP).
 * - PrismaService (singleton per process)
 * - RBAC policy + scope check (M2/M3 sẽ đầy đủ)
 * - State machine cho WO / Incident
 * - SLA engine (active_elapsed, is_overdue)
 * - Inventory domain
 *
 * API và worker cùng import package này; mỗi process có 1 PrismaService instance.
 */
export * from './prisma/prisma.service';
export * from './errors/app-error';
export * from './rbac/policy';
export * from './state-machine/work-order.machine';
export * from './state-machine/asset.machine';
export * from './state-machine/incident.machine';
export * from './state-machine/approval.machine';
export * from './sla/sla.engine';
export * from './storage/storage-adapter';
export * from './ai/ai-provider';
export * from './ai/mock-ai-provider';
export * from './ai/gemini-ai-provider';
export * from './ai/rag-ai-provider';
export * from './ai/provider.factory';
export * from './rag';
export * from './cost';
export * from './stock';
export * from './maintenance';
export * from './audit';
export * from './codes/code-generator';
export * from './presenters';
