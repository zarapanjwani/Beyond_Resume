/**
 * LinkedIn, Naukri and Internshala do not let apps read their listings, so they are never scraped.
 * Instead the user gets a link that opens the same search on each site. These are search pages,
 * not job links, and are labelled that way. Pure function (unit tested).
 */
export type SiteLink = { site: 'linkedin' | 'naukri' | 'internshala'; label: string; url: string };

const slug = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

export function buildSiteLinks(q: { role: string; city: string; remoteOnly: boolean; internship: boolean }): SiteLink[] {
  const role = q.role.replace(/\s+/g, ' ').trim();
  const city = q.remoteOnly ? '' : q.city.trim();
  const li = new URLSearchParams({ keywords: role, location: city || 'India' });
  if (q.internship) li.set('f_E', '1');
  if (q.remoteOnly) li.set('f_WT', '2');
  const naukriRole = slug(`${role}${q.remoteOnly ? ' work from home' : ''}`);
  const naukri = `https://www.naukri.com/${naukriRole}-jobs${city ? `-in-${slug(city)}` : ''}`;
  const kind = q.internship ? 'internship' : 'jobs';
  const base = q.internship ? 'internships' : 'jobs';
  const intern = `https://internshala.com/${base}/${q.remoteOnly ? 'work-from-home-' : ''}${slug(role)}-${kind}${city ? `-in-${slug(city)}` : ''}/`;
  return [
    { site: 'linkedin', label: 'LinkedIn', url: `https://www.linkedin.com/jobs/search/?${li}` },
    { site: 'naukri', label: 'Naukri', url: naukri },
    { site: 'internshala', label: 'Internshala', url: intern },
  ];
}
