import fs from 'node:fs';
import path from 'node:path';

/**
 * Client-facing quote/email brands are fixed by work type for now (not tenant logo).
 * Outdoor → Cultivate World. Inspection / construction → MSG Build.
 */

export type DocumentBrandId = 'cultivate' | 'ms_global';

export interface DocumentBrand {
  id: DocumentBrandId;
  /** Shown on PDF "FROM" and email footer. */
  displayName: string;
  /** Short label in email header. */
  shortName: string;
  primary: string;
  primaryDark: string;
  ink: string;
  muted: string;
  row: string;
  hair: string;
  rule: string;
  pageBg: string;
  cardBorder: string;
  headerBg: string;
  headerText: string;
  headerMuted: string;
  accentBar: string;
  link: string;
  footerMuted: string;
  siteUrl: string;
  siteLabel: string;
  contactEmail: string;
  /** Shown in the email footer when the brand publishes a phone number. */
  phone?: string;
  /** PNG under server/src/assets/brand (copied to dist on build). */
  logoFileName: string;
  /** Extra FROM lines under the brand name on the PDF. */
  companyLines: string[];
}

const CULTIVATE: DocumentBrand = {
  id: 'cultivate',
  displayName: 'Cultivate Gardening & Landscaping LLC',
  shortName: 'Cultivate World',
  primary: '#00641c',
  primaryDark: '#1b5e20',
  ink: '#152018',
  muted: '#5f6368',
  row: '#e8f5e9',
  hair: '#dddddd',
  rule: '#e4e4e4',
  pageBg: '#eef2ee',
  cardBorder: '#d7e0d6',
  headerBg: '#ffffff',
  headerText: '#00641c',
  headerMuted: '#5f6d5c',
  accentBar: '#00641c',
  link: '#00641c',
  footerMuted: '#8a958a',
  siteUrl: 'https://cultivateworld.com',
  siteLabel: 'cultivateworld.com',
  contactEmail: 'ceo@cultivateworld.com',
  logoFileName: 'cultivate-logo.png',
  // Address is filled from the quote's branch/location at PDF build time.
  companyLines: [
    'Outdoor living services',
    'ceo@cultivateworld.com',
    'cultivateworld.com',
  ],
};

const MS_GLOBAL: DocumentBrand = {
  id: 'ms_global',
  displayName: 'MSG Build',
  shortName: 'MSG Build',
  // Sampled from msgbuild.com: navy ink, cream paper, coral accent.
  primary: '#141b2d',
  primaryDark: '#141b2d',
  ink: '#141b2d',
  muted: '#5c6376',
  row: '#eae5db',
  hair: '#e3ddd0',
  rule: '#e3ddd0',
  pageBg: '#f4f1ea',
  cardBorder: '#e3ddd0',
  headerBg: '#ffffff',
  headerText: '#141b2d',
  headerMuted: '#5c6376',
  accentBar: '#ff7a30',
  link: '#b8470f',
  footerMuted: '#858b9b',
  siteUrl: 'https://msgbuild.com',
  siteLabel: 'msgbuild.com',
  contactEmail: 'info@msgbuild.com',
  phone: '(818) 294-2477',
  logoFileName: 'msg-build-logo.png',
  companyLines: [
    'Los Angeles, CA',
    '(818) 294-2477',
    'info@msgbuild.com',
    'msgbuild.com',
  ],
};

export function documentBrandIdForWorkType(workType?: string | null): DocumentBrandId {
  return workType === 'inspection' || workType === 'construction' ? 'ms_global' : 'cultivate';
}

export function getDocumentBrand(workType?: string | null): DocumentBrand {
  return documentBrandIdForWorkType(workType) === 'ms_global' ? MS_GLOBAL : CULTIVATE;
}

export function getDocumentBrandById(id?: DocumentBrandId | null): DocumentBrand {
  return id === 'ms_global' ? MS_GLOBAL : CULTIVATE;
}

function brandAssetDirs() {
  // src first so a rebuilt logo is not hidden by an older dist copy while tsx is running.
  return [
    path.resolve(process.cwd(), 'src/assets/brand'),
    path.resolve(process.cwd(), 'dist/assets/brand'),
    path.resolve(process.cwd(), 'assets/brand'),
  ];
}

export function readBrandLogo(brand: DocumentBrand): Buffer | null {
  const names = [brand.logoFileName];
  if (brand.id === 'ms_global') names.push('ms-global-logo-wide.png', 'ms-global-logo.png');
  if (brand.id === 'cultivate') names.push('cultivate-logo.png');
  for (const dir of brandAssetDirs()) {
    for (const name of names) {
      const full = path.join(dir, name);
      if (fs.existsSync(full)) return fs.readFileSync(full);
    }
  }
  return null;
}
