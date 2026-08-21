export interface AuditI {
  companyId: string;
  userId: string;
  action: string;
  entity: string;
  entityId: string;
  before: Object;
  after: Object;
  ipAddress?: string;
  userAgent?: string;
}

export interface CreateAuditTrailData {
  companyId: string;
  userId: string;

  action: string;
  entity: string;
  entityId: string;

  before?: Record<string, any> | null;
  after?: Record<string, any> | null;

  ipAddress?: string;
  userAgent?: string;
}
