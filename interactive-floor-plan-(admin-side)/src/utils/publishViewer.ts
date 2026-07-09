import { supabase } from './supabase';
import { Company } from '../types';

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'company';
}

function randomSuffix(): string {
  return Math.random().toString(36).slice(2, 6);
}

export function getViewerUrl(slug: string): string {
  const base = (import.meta.env.VITE_VIEWER_BASE_URL ?? window.location.origin).replace(/\/$/, '');
  return `${base}/v/${slug}`;
}

async function generateUniqueSlug(companyName: string): Promise<string> {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const candidate = `${slugify(companyName)}-${randomSuffix()}`;
    const { data } = await supabase
      .from('companies')
      .select('id')
      .eq('viewer_slug', candidate)
      .maybeSingle();

    if (!data) return candidate;
  }

  return `${slugify(companyName)}-${Date.now().toString(36)}`;
}

export async function publishCompanyViewer(company: Company): Promise<{
  slug: string;
  url: string;
  company: Company;
  alreadyPublished: boolean;
}> {
  if (company.is_published && company.viewer_slug) {
    return {
      slug: company.viewer_slug,
      url: getViewerUrl(company.viewer_slug),
      company,
      alreadyPublished: true,
    };
  }

  const slug = await generateUniqueSlug(company.company_name);
  const publishedAt = new Date().toISOString();

  const { data, error } = await supabase
    .from('companies')
    .update({
      viewer_slug: slug,
      is_published: true,
      published_at: publishedAt,
      updated_at: publishedAt,
    })
    .eq('id', company.id)
    .select('*')
    .single();

  if (error) throw error;

  const updated = data as Company;
  return {
    slug,
    url: getViewerUrl(slug),
    company: updated,
    alreadyPublished: false,
  };
}
