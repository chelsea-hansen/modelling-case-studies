'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ACCESS, FIELDS, categories, prepare, run } = require('./paper-submission.cjs');
const readme = fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8');
const category = 'Vector-borne diseases — Dengue';

function submission(overrides = {}, eol = '\n') {
  const paper = {
    title: 'A new modelling study for public health',
    publication: 'https://doi.org/10.1234/example',
    fulltext: 'https://example.org/full-text',
    category, authors: 'Example et al.', year: '2024', journal: 'Example Journal',
    setting: 'Kenya', decision: 'Choosing an intervention.', access: `- [x] ${ACCESS}`,
    ...overrides,
  };
  return Object.entries(FIELDS).map(([key, label]) => `### ${label}\n\n${paper[key] ?? ''}`).join('\n\n').replace(/\n/g, eol);
}

test('adds a paper only inside the selected empty section and preserves all other content', () => {
  const fixture = '<details>\n<summary><strong>Neglected tropical diseases</strong></summary>\n\n<details>\n<summary>Schistosomiasis</summary>\n\n<!-- Add papers here using the template at the bottom of this file. -->\n\n</details>\n\n</details>\n';
  const { updated } = prepare(fixture, submission({ category: 'Neglected tropical diseases — Schistosomiasis' }));
  const start = updated.indexOf('<summary>Schistosomiasis</summary>');
  const end = updated.indexOf('</details>', start);
  assert.match(updated.slice(start, end), /A new modelling study/);
  assert.doesNotMatch(updated.slice(start, end), /Add papers here/);
  assert.equal(updated.slice(0, start), fixture.slice(0, fixture.indexOf('<summary>Schistosomiasis</summary>')));
  assert.equal(updated.slice(end), fixture.slice(fixture.indexOf('</details>', fixture.indexOf('<summary>Schistosomiasis</summary>'))));
  assert.match(updated, /<!-- DOI: 10\.1234\/example -->/);
  assert.match(updated, /Example et al\. \(2024\)\. \*Example Journal\*\.  \r?\nSetting: Kenya\./);
  assert.equal(categories(updated).length, categories(fixture).length);
});

test('appends to a populated section without removing existing papers', () => {
  const { updated } = prepare(readme, submission({ category: 'Respiratory viruses — Respiratory syncytial virus (RSV)' }));
  const part = updated.split('<summary>Respiratory syncytial virus (RSV)</summary>')[1].split('</details>')[0];
  assert.match(part, /Hansen et al\./);
  assert.match(part, /Hodgson et al\./);
  assert.match(part, /A new modelling study/);
});

test('adds a paper directly under Other without creating subheadings', () => {
  const fixture = '<details>\n<summary><strong>Other</strong></summary>\n\n<!-- Add papers here using the template at the bottom of this file. -->\n\n</details>\n';
  const { updated } = prepare(fixture, submission({ category: 'Other' }));
  const part = updated.split('<summary><strong>Other</strong></summary>')[1].split('</details>')[0];
  assert.match(part, /A new modelling study/);
  assert.doesNotMatch(part, /<details>|<summary>/);
  assert.ok(categories(updated).some(item => item.category === 'Other'));
});

test('adds a methods paper to Nowcasting without changing disease sections', () => {
  const { updated } = prepare(readme, submission({ category: 'Modelling and surveillance methods — Nowcasting' }));
  const start = readme.indexOf('<summary>Nowcasting</summary>');
  const end = readme.indexOf('</details>', start);
  const updatedEnd = updated.indexOf('</details>', start);
  assert.equal(updated.slice(0, start), readme.slice(0, start));
  assert.equal(updated.slice(updatedEnd), readme.slice(end));
  assert.match(updated.slice(start, updatedEnd), /McGough et al\./);
  assert.match(updated.slice(start, updatedEnd), /A new modelling study/);
});

test('preserves Windows line endings and accepts Windows issue text', () => {
  const windows = readme.replace(/\r?\n/g, '\r\n');
  const { updated } = prepare(windows, submission({}, '\r\n'));
  assert.doesNotMatch(updated, /(?<!\r)\n/);
});

test('rejects duplicates by DOI, normalized title, and free full-text link', () => {
  assert.throws(() => prepare(readme, submission({ publication: 'https://doi.org/10.1056/NEJMoa1411100' })), /already/);
  assert.throws(() => prepare(readme, submission({ title: 'MEASURING THE IMPACT OF EBOLA CONTROL MEASURES IN SIERRA LEONE!' })), /already/);
  assert.throws(() => prepare(readme, submission({ fulltext: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC4084874/' })), /already/);
  const once = prepare(readme, submission()).updated;
  assert.throws(() => prepare(once, submission()), /already/);
});

test('rejects executable URLs, credentials, multiline fields and malformed DOIs', () => {
  for (const url of ['javascript:alert(1)', 'file:///tmp/readme', 'https://user:pass@example.org/paper', 'http://example.org/paper']) {
    assert.throws(() => prepare(readme, submission({ fulltext: url })), /HTTPS/);
  }
  assert.throws(() => prepare(readme, submission({ title: 'A title\n</details>' })), /single line/);
  assert.throws(() => prepare(readme, submission({ publication: 'https://doi.org/not-a-doi' })), /malformed/);
});

test('rejects missing confirmations, years, categories and duplicate form headings', () => {
  assert.throws(() => prepare(readme, submission({ access: `- [ ] ${ACCESS}` })), /confirmation/);
  assert.throws(() => prepare(readme, submission({ year: 'next year' })), /year/);
  assert.throws(() => prepare(readme, submission({ category: '../../README.md' })), /category/);
  assert.throws(() => prepare(readme, submission({ decision: '' })), /decision/);
  assert.throws(() => prepare(readme, submission() + '\n\n### Full paper title\n\nOther title'), /only once/);
});

test('escapes submitted HTML and Markdown, and handles parentheses in full-text URLs', () => {
  const { updated } = prepare(readme, submission({
    title: 'Model </details> [test] *text*',
    setting: '<script>alert(1)</script> @someone',
    fulltext: 'https://example.org/article(2024)',
  }));
  assert.match(updated, /&lt;\/details&gt;/);
  assert.match(updated, /\\\[test\\\]/);
  assert.match(updated, /&lt;script&gt;/);
  assert.doesNotMatch(updated, /@someone/);
  assert.match(updated, /article%282024%29/);
  assert.equal(categories(updated).length, categories(readme).length);
});

test('uses the publication URL when no separate full-text link is supplied', () => {
  const { updated } = prepare(readme, submission({ fulltext: '_No response_' }));
  assert.match(updated, /\]\(https:\/\/doi\.org\/10\.1234\/example\)/);
});

test('the form has every current category, in README order, and requires access confirmation', () => {
  const form = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '.github', 'ISSUE_TEMPLATE', 'paper-submission.yml'), 'utf8'));
  assert.deepEqual(form.body.find(field => field.id === 'category').attributes.options, categories(readme).map(item => item.category));
  assert.equal(form.body.find(field => field.id === 'access').attributes.options[0].required, true);
  assert.equal(form.body.find(field => field.id === 'access').attributes.options[0].label, ACCESS);
  assert.ok(categories(readme).length > 0);
  assert.equal(new Set(categories(readme).map(item => item.category)).size, categories(readme).length);
  assert.match(categories(readme)[0].category, /Ebola/);
  assert.doesNotMatch(readme, /<details\s+open/);
});

function mockApi({ body = submission(), proposals = [], branchExists = false, failPr = false } = {}) {
  const calls = [];
  const record = (name, result) => async args => { calls.push({ name, args }); return { data: typeof result === 'function' ? result(args) : result }; };
  const github = { rest: {
    issues: {
      get: record('issue.get', { number: 7, state: 'open', title: '[Paper]: Example', body }),
      listComments: record('comments.list', []),
      createComment: record('comment.create', {}), updateComment: record('comment.update', {}),
    },
    pulls: { list: record('pulls.list', proposals), create: async args => {
      calls.push({ name: 'pull.create', args });
      if (failPr) throw new Error('PR creation blocked by repository settings.');
      return { data: { html_url: 'https://github.com/owner/repo/pull/8' } };
    } },
    repos: { get: record('repo.get', { default_branch: 'main' }), getContent: record('content.get', {
      type: 'file', encoding: 'base64', content: Buffer.from(readme).toString('base64'),
    }) },
    git: {
      getRef: async args => {
        calls.push({ name: 'ref.get', args });
        if (args.ref !== 'heads/main' && !branchExists) throw Object.assign(new Error('Missing branch'), { status: 404 });
        return { data: { object: { sha: 'base-sha' } } };
      },
      getCommit: record('commit.get', { tree: { sha: 'base-tree' } }),
      createTree: record('tree.create', { sha: 'new-tree' }),
      createCommit: record('commit.create', { sha: 'new-commit' }),
      createRef: record('ref.create', {}), updateRef: record('ref.update', {}),
    },
  } };
  github.paginate = async (method, args) => (await method(args)).data;
  return { github, calls, context: { repo: { owner: 'owner', repo: 'repo' } }, core: { info() {} }, issueNumber: 7 };
}

test('automation creates one README-only proposal on its own branch and never changes main', async () => {
  const mock = mockApi();
  await run(mock);
  const tree = mock.calls.find(call => call.name === 'tree.create').args;
  assert.deepEqual(tree.tree.map(item => item.path), ['README.md']);
  assert.match(tree.tree[0].content, /A new modelling study/);
  const branch = mock.calls.find(call => call.name === 'ref.create').args;
  assert.equal(branch.ref, 'refs/heads/codex/paper-7');
  const pr = mock.calls.find(call => call.name === 'pull.create').args;
  assert.equal(pr.base, 'main');
  assert.equal(pr.head, 'codex/paper-7');
  assert.match(pr.body, /Closes #7/);
  assert.match(pr.body, /has not verified/);
  assert.equal(mock.calls.filter(call => call.name === 'ref.update').length, 0);
});

test('invalid submissions do not write branches or commits', async () => {
  const mock = mockApi({ body: submission({ access: '' }) });
  await assert.rejects(run(mock), /confirmation/);
  assert.equal(mock.calls.filter(call => /^(tree|commit|ref)\.(create|update)$/.test(call.name)).length, 0);
  assert.ok(mock.calls.some(call => call.name === 'comment.create'));
});

test('retries do not overwrite existing reviewer proposals or recreate closed ones', async () => {
  for (const state of ['open', 'closed']) {
    const mock = mockApi({ proposals: [{ state, html_url: 'https://github.com/owner/repo/pull/8' }] });
    await run(mock);
    assert.equal(mock.calls.filter(call => /^(tree|commit|ref)\.(create|update)$/.test(call.name)).length, 0);
    assert.equal(mock.calls.filter(call => call.name === 'pull.create').length, 0);
  }
});

test('a failed PR creation leaves main untouched and can recover the prepared branch', async () => {
  const failure = mockApi({ failPr: true });
  await assert.rejects(run(failure), /blocked/);
  assert.equal(failure.calls.filter(call => call.name === 'ref.update').length, 0);
  const retry = mockApi({ branchExists: true });
  await run(retry);
  assert.equal(retry.calls.find(call => call.name === 'ref.update').args.ref, 'heads/codex/paper-7');
});
