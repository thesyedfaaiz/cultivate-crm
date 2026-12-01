import fs from 'node:fs';
import path from 'node:path';

/**
 * Client-facing quote/email brands are fixed by work type for now (not tenant logo).
 * Outdoor → Cultivate. Inspection / construction → MS Global Inspections.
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
  displayName: 'MS Global Inspections',
  shortName: 'MS Global',
  primary: '#1e3a8a',
  primaryDark: '#0a111f',
  ink: '#0a111f',
  muted: '#5b6472',
  row: '#eef2ff',
  hair: '#d8dee9',
  rule: '#d0d7e2',
  pageBg: '#e8ecf3',
  cardBorder: '#cfd6e2',
  headerBg: '#0a111f',
  headerText: '#ffffff',
  headerMuted: '#a5b4fc',
  accentBar: '#a5b4fc',
  link: '#1e3a8a',
  footerMuted: '#8b93a3',
  siteUrl: 'https://msginspections.com',
  siteLabel: 'msginspections.com',
  contactEmail: 'info@msginspections.com',
  logoFileName: 'ms-global-logo-wide.png',
  companyLines: [
    'Los Angeles, CA · Since 2014',
    'Inspection & construction',
    'info@msginspections.com',
    'msginspections.com',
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

function brandAssetsDir() {
  // Build copies brand assets to dist/assets/brand; tsx uses src/assets/brand.
  const candidates = [
    path.resolve(process.cwd(), 'dist/assets/brand'),
    path.resolve(process.cwd(), 'src/assets/brand'),
    path.resolve(process.cwd(), 'assets/brand'),
  ];
  return candidates.find((dir) => fs.existsSync(dir)) ?? candidates[1]!;
}

export function readBrandLogo(brand: DocumentBrand): Buffer | null {
  const full = path.join(brandAssetsDir(), brand.logoFileName);
  if (!fs.existsSync(full)) {
    // Prefer wide mark; fall back to icon-only crop from the site.
    const fallback = path.join(brandAssetsDir(), 'ms-global-logo.png');
    if (brand.id === 'ms_global' && fs.existsSync(fallback)) {
      return fs.readFileSync(fallback);
    }
    const cultivate = path.join(brandAssetsDir(), 'cultivate-logo.png');
    if (brand.id === 'cultivate' && fs.existsSync(cultivate)) {
      return fs.readFileSync(cultivate);
    }
    return null;
  }
  return fs.readFileSync(full);
}
