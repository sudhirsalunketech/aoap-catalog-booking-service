import { ExportRequestDto } from '@aoap/aoap-data-layer';
import type { Request } from 'express';
import {
  type AuthenticatedStaffRequest,
  tryResolveStaffIdFromRequest,
} from './auth-request.util';

/** Attach authenticated staff id for PDF export attribution (server-side only). */
export function attachExportStaffId(
  req: AuthenticatedStaffRequest | Request | undefined,
  body: ExportRequestDto,
): ExportRequestDto {
  const staffId = req
    ? tryResolveStaffIdFromRequest(req as AuthenticatedStaffRequest)
    : undefined;
  if (!staffId) return body;
  return { ...body, exportedByStaffId: staffId };
}
