export interface AuditI {
    companyId: string
    userId: string
    action: string
    entity: string
    entityId: string
    before: Object
    after: Object
    ipAddress?: string
    userAgent?: string

}