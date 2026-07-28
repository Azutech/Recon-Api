// src/common/interfaces/jwt-payload.interface.ts
export interface IJwtPayload {
  sub: string;
  email: string;
  companyId: string;
  role: string;
  isAdmin: boolean;
}
