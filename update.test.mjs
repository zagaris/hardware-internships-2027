import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildReadme, cell, isPast } from './update.mjs';

const december = new Date('2026-12-23T12:00:00Z');
const job = (n, extra = {}) => ({
  slug: `job-${n}`, title: `Intern ${n}`, company: 'Acme', location: 'Austin, USA', role: 'FPGA', seniority: 'Intern',
  postedAt: '2026-12-01T00:00:00Z', visa: null, clearance: false, usPersonsOnly: false, ...extra
});
const many = Array.from({ length: 40 }, (_, i) => job(i));

test('drops internships whose season has started', () => {
  assert.equal(isPast('Co-Op, Thermal Test Engineer, Fall 2026', december), true);
  assert.equal(isPast('Mechanical Design Intern (Winter 2026 - 2027)', december), false);
  assert.equal(isPast('FPGA Intern', december), false);
  assert.equal(isPast('Intern, Summer 2027', new Date('2027-03-01T00:00:00Z')), false);
});

test('employer text cannot break the table or add markup', () => {
  assert.equal(cell('A | B\n[x](y) <b> @team'), 'A &#124; B &#91;x&#93;(y) &lt;b&gt; &#64;team');
});

test('keeps the old list when the source looks broken', () => {
  assert.throws(() => buildReadme([job(1)], december), /Only 1 internships/);
});

test('puts every job in once, with its marks', () => {
  const md = buildReadme([...many, job('x', { role: 'Something new' }), job('g', { seniority: 'Junior', usPersonsOnly: true }), job('s', { seniority: 'Senior' })], december);
  assert.equal(md.match(/\/jobs\//g).length, 42);
  assert.match(md, /## Other hardware/);
  assert.match(md, /job-g\?[^)]*\) 🇺🇸/);
});
