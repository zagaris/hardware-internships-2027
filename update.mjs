// Rebuilds README.md from the open jobs on OpenHardwareJobs. No dependencies: node update.mjs
// For a local test, pass a file instead of using the live site: node update.mjs jobs.json
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const SITE = 'https://openhardwarejobs.com';

/** Fewer internships than this means something is wrong at the source, so the old list is kept. */
const MIN_INTERNSHIPS = 30;

const SECTIONS = [
  ['Mechanical', ['Mechanical']],
  ['Electrical, PCB and power', ['Electrical / PCB', 'Power Electronics']],
  ['Embedded and firmware', ['Embedded / Firmware']],
  ['FPGA', ['FPGA']],
  ['Chip design and verification', ['ASIC / RTL Design', 'Design Verification', 'Physical Design & DFT', 'Analog / Mixed-Signal']],
  ['RF and photonics', ['RF / Microwave', 'Photonics / Optics']],
  ['Test, integration and systems', ['Hardware Test & Systems']]
];
const OTHER = 'Other hardware';

/** An internship whose title names only seasons that have started, such as "Fall 2026" read in December 2026. */
export function isPast(title, now) {
  const years = [...title.matchAll(/\b20(\d\d)\b/g)].map((m) => 2000 + Number(m[1]));
  if (!years.length) return false;
  const firstOpenYear = now.getUTCMonth() >= 9 ? now.getUTCFullYear() + 1 : now.getUTCFullYear();
  return Math.max(...years) < firstOpenYear;
}

/** Titles come from employers, so nothing in them may break the table or turn into markup. */
export const cell = (text) =>
  text
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/[\\`*_{}[\]|~@#]/g, (c) => `&#${c.charCodeAt(0)};`);

const link = (path) => `${SITE}${path}?utm_source=github&utm_medium=list&utm_campaign=internships`;
const day = (iso) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const anchor = (heading) => heading.toLowerCase().replace(/[^a-z0-9 -]/g, '').replace(/ /g, '-');

function table(jobs) {
  const rows = [...jobs]
    .sort((a, b) => b.postedAt.localeCompare(a.postedAt) || a.slug.localeCompare(b.slug))
    .map((j) => {
      const marks = `${j.usPersonsOnly ? ' 🇺🇸' : ''}${j.clearance ? ' 🔒' : ''}${j.visa === 'no-sponsorship' ? ' 🛂' : ''}`;
      return `| **${cell(j.company)}** | [${cell(j.title)}](${link(`/jobs/${j.slug}`)})${marks} | ${cell(j.location)} | ${day(j.postedAt)} |`;
    });
  return ['| Company | Role | Location | Posted |', '| --- | --- | --- | --- |', ...rows].join('\n');
}

export function buildReadme(jobs, now) {
  const internships = jobs.filter((j) => j.seniority === 'Intern' && !isPast(j.title, now));
  const newGrad = jobs.filter((j) => j.seniority === 'Junior');
  if (internships.length < MIN_INTERNSHIPS) throw new Error(`Only ${internships.length} internships found. Keeping the old list.`);

  const known = new Set(SECTIONS.flatMap(([, roles]) => roles));
  const sections = [...SECTIONS.map(([name, roles]) => [name, internships.filter((j) => roles.includes(j.role))]), [OTHER, internships.filter((j) => !known.has(j.role))]].filter(
    ([, list]) => list.length
  );
  const companies = new Set([...internships, ...newGrad].map((j) => j.company)).size;
  const date = now.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  const heading = 'New grad and entry level';

  return `# Hardware engineering internships and new grad jobs, 2027

**${internships.length} internships** and **${newGrad.length} new grad and entry-level jobs** at ${companies} companies. Only hardware: mechanical, electrical, embedded, FPGA, chip design, RF, photonics and test.

Updated daily with jobs from the companies' own careers pages. Last change: ${date}.

⭐ Star this repository to find it again. To hear about new roles, [get one email a week](${link('/alerts')}), no account needed.

## Contents

${sections.map(([name, list]) => `- [${name}](#${anchor(name)}) (${list.length})`).join('\n')}
${newGrad.length ? `- [${heading}](#${anchor(heading)}) (${newGrad.length})\n` : ''}
**Marks:** 🇺🇸 the posting asks for a US person (citizen or permanent resident, for example) · 🔒 it mentions a security clearance · 🛂 it says no visa sponsorship. We detect these from the text automatically, so check the posting. No mark means we found nothing, not that there is no rule.

${sections.map(([name, list]) => `## ${name}\n\n${table(list)}`).join('\n\n')}
${newGrad.length ? `\n## ${heading}\n\n${table(newGrad)}\n` : ''}
## About this list

The jobs come from [OpenHardwareJobs](${link('/')}), a job board only for hardware engineering. Each link opens the job's page there, with the full description and a button to the company's own application form. A job leaves this list after the company takes it down.

Found a mistake, or a company that should be here? Open an issue.
`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let jobs;
  if (process.argv[2]) {
    jobs = JSON.parse(readFileSync(process.argv[2], 'utf8'));
  } else {
    const res = await fetch(`${SITE}/data/jobs.json`, { signal: AbortSignal.timeout(60_000) });
    if (!res.ok) throw new Error(`${SITE} answered ${res.status}`);
    jobs = await res.json();
  }
  const undated = (s) => s.replace(/Last change: .*/, '');
  let old = '';
  try {
    old = readFileSync('README.md', 'utf8');
  } catch {
    // First run.
  }
  const next = buildReadme(jobs, new Date());
  if (undated(old) === undated(next)) console.log('No changes.');
  else {
    writeFileSync('README.md', next);
    console.log('README.md updated.');
  }
}
