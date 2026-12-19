import { Types } from 'mongoose';
import type { TenantContext } from '../../access/application/PermissionResolver.js';
import type { CommunicationService } from '../../communications/application/CommunicationService.js';
import {
  buildEmailImageAttachment,
  EMAIL_ATTACHMENT_MAX_PER_FILE_BYTES,
  EMAIL_ATTACHMENT_MAX_TOTAL_BYTES,
} from '../domain/emailImageForAttachment.js';
import { publicEmailMediaUrl, signEmailMediaToken } from '../domain/emailMediaToken.js';
import type { FileService } from './FileService.js';

type StagePhoto = { fileId?: Types.ObjectId; name?: string };

export async function buildStageDoneNotifyOptions(
  fileService: FileService,
  actor: TenantContext,
  stage: { photos?: StagePhoto[] },
  notifyMediaFileIds: string[] | undefined,
): Promise<Parameters<CommunicationService['notifyClient']>[2] | undefined> {
  if (!notifyMediaFileIds || notifyMediaFileIds.length === 0) return undefined;

  const allowed = new Set(
    (stage.photos ?? []).map((photo) => String(photo.fileId)).filter(Boolean),
  );
  const selected = notifyMediaFileIds.filter((id) => allowed.has(id));
  if (selected.length === 0) return undefined;

  const attachments: Array<{ filename: string; content: Buffer; contentType: string }> = [];
  const bodyLines: string[] = [];
  let attachmentBytes = 0;
  let attachedCompressed = false;

  for (const fileId of selected) {
    try {
      const opened = await fileService.open(actor, fileId);
      const type = opened.file.contentType || 'application/octet-stream';
      const name = opened.file.originalName || 'file';

      if (type.startsWith('video/')) {
        bodyLines.push(`Video: ${name} (available in your project)`);
        continue;
      }

      if (!type.startsWith('image/')) {
        bodyLines.push(`File: ${name} (available in your project)`);
        continue;
      }

      const token = signEmailMediaToken(actor.organizationId, fileId);
      const fullUrl = publicEmailMediaUrl(actor.organizationId, fileId, token);

      const remainingBudget = EMAIL_ATTACHMENT_MAX_TOTAL_BYTES - attachmentBytes;
      const perFileCap = Math.min(
        EMAIL_ATTACHMENT_MAX_PER_FILE_BYTES,
        remainingBudget,
      );

      if (perFileCap < 64 * 1024) {
        bodyLines.push(`Photo: ${name} — View full resolution: ${fullUrl}`);
        continue;
      }

      const packaged = await buildEmailImageAttachment({
        buffer: opened.buffer,
        contentType: type,
        originalName: name,
        maxBytes: perFileCap,
      });

      if (packaged) {
        attachments.push({
          filename: packaged.filename,
          content: packaged.buffer,
          contentType: packaged.contentType,
        });
        attachmentBytes += packaged.buffer.length;
        if (packaged.compressed) attachedCompressed = true;
        const previewNote = packaged.compressed
          ? ' (preview attached; full resolution at link below)'
          : '';
        bodyLines.push(`Photo: ${name}${previewNote}\nView full resolution: ${fullUrl}`);
      } else {
        bodyLines.push(`Photo: ${name} — View full resolution: ${fullUrl}`);
      }
    } catch (error) {
      console.error('[messages] stage media skipped', fileId, error);
    }
  }

  if (attachments.length === 0 && bodyLines.length === 0) return undefined;

  const intro = attachedCompressed
    ? 'Large photos are attached as previews. Open the links below for full resolution.'
    : undefined;

  const bodyExtra = [intro, ...bodyLines].filter(Boolean).join('\n\n');

  return {
    attachments: attachments.length > 0 ? attachments : undefined,
    bodyExtra: bodyExtra || undefined,
  };
}