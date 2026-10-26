'use strict';

// Only bibliography text is accepted from issues. No submitted URLs are fetched,
// no submitted code is executed, and the default branch is never changed here.
const FIELDS = {
  title: 'Full paper title',
  publication: 'Publication link',
  fulltext: 'Open full-text link',
  category: 'Disease category',
  authors: 'Author citation',
  year: 'Publication year',
  journal: 'Journal',
  setting: 'Setting',
  decision: 'Public health decision',
  access: 'Access confirmation',
};
const ACCESS = 'I checked that the full text is legally available without payment or institutional sign-in.';
const STATUS = '<!-- paper-submission-status -->';

function categories(readme) {
  const body = readme.split(/^---\s*$/m)[0];
  const stack = [];
  const result = [];
  for (const match of body.matchAll(/<details>|<summary>(.*?)<\/summary>|<\/details>/g)) {
    if (match[0] === '<details>') {
      if (stack.length) stack.at(-1).hasChildren = true;
      stack.push({});
    } else if (match[0] === '</details>') {
      const section = stack.pop();
      if (!section) throw new Error('The README has an unmatched closing section.');
      if (stack.length === 1) {
        if (!section.title || !stack[0].title) throw new Error('A README section has no title.');
        result.push({
          category: `${stack[0].title} — ${section.title}`,
          close: match.index,
        });
      } else if (stack.length === 0 && !section.hasChildren) {
        if (!section.title) throw new Error('A README section has no title.');
        result.push({ category: section.title, close: match.index });
      }
    } else {
      if (!stack.length) throw new Error('The README has a summary outside a section.');
      stack.at(-1).title = match[1].replace(/<\/?strong>/g, '');
    }
  }
  if (stack.length) throw new Error('The README has an unclosed section.');
  return result;
}

function parseBody(body) {
  if (typeof body !== 'string' || body.length > 30000) throw new Error('The submission is missing or too long.');
  const sections = new Map();
  const headings = [...body.replace(/\r\n/g, '\n').matchAll(/^### (.+)\n/gm)];
  for (let i = 0; i < headings.length; i++) {
    const heading = headings[i][1].trim();
    if (sections.has(heading)) throw new Error('Each form field must appear only once.');
    sections.set(heading, body.replace(/\r\n/g, '\n').slice(
      headings[i].index + headings[i][0].length,
      headings[i + 1]?.index ?? body.replace(/\r\n/g, '\n').length,
    ).trim());
  }
  const values = {};
  for (const [key, label] of Object.entries(FIELDS)) {
    const value = sections.get(label);
    values[key] = value === '_No response_' ? '' : (value ?? '');
  }
  return values;
}

function line(value, label, max = 500) {
  if (!value || value.length > max || /[\r\n\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(value)) {
    throw new Error(`Please provide a single line for ${label} (at most ${max} characters).`);
  }
  return value;
}

function httpsLink(value, label) {
  line(value, label, 2000);
  let url;
  try { url = new URL(value); } catch { throw new Error(`${label} must be a complete HTTPS link.`); }
  if (url.protocol !== 'https:' || url.username || url.password || url.port || /[\s<>"'\\]/u.test(value)) {
    throw new Error(`${label} must be an HTTPS link without embedded credentials.`);
  }
  return url.href;
}

function doiFrom(url) {
  const parsed = new URL(url);
  if (!['doi.org', 'dx.doi.org'].includes(parsed.hostname.toLowerCase())) return '';
  let doi;
  try { doi = decodeURIComponent(parsed.pathname.slice(1)); } catch { throw new Error('The DOI link is malformed.'); }
  if (!/^10\.\d{4,9}\/[^\s<>"']+$/iu.test(doi)) throw new Error('The DOI link is malformed.');
  return doi;
}

function escapeText(value) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/@/g, '&#64;').replace(/[\\`*_{}\[\]#!|]/g, '\\$&');
}

function titleKey(value) {
  return value.replace(/&#64;/g, '@').replace(/&amp;/g, '&')
    .normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

function prepare(readme, body) {
  const paper = parseBody(body);
  for (const key of ['title', 'authors', 'journal', 'setting']) line(paper[key], FIELDS[key]);
  if (!paper.decision || paper.decision.length > 2000) {
    throw new Error('Please briefly describe the public health decision (at most 2000 characters).');
  }
  if (!/^\d{4}$/.test(paper.year) || +paper.year < 1800 || +paper.year > new Date().getUTCFullYear() + 1) {
    throw new Error('Please provide a four-digit publication year.');
  }
  if (paper.access !== `- [x] ${ACCESS}` && paper.access !== `- [X] ${ACCESS}`) {
    throw new Error('Please check the open-access confirmation after opening the full text.');
  }
  paper.publication = httpsLink(paper.publication, FIELDS.publication);
  paper.fulltext = paper.fulltext ? httpsLink(paper.fulltext, FIELDS.fulltext) : paper.publication;
  paper.doi = doiFrom(paper.publication);
  const section = categories(readme).find(item => item.category === paper.category);
  if (!section) throw new Error('Please choose a disease category from the form.');
  const entries = [...readme.split(/^---\s*$/m)[0].matchAll(/^\*\*\[(.+)\]\((https:\/\/.+)\)\*\*\s*$/gm)];
  const normalizedUrl = url => url.replace(/\/$/, '').toLowerCase();
  if ((paper.doi && readme.toLowerCase().includes(paper.doi.toLowerCase())) || entries.some(entry =>
    titleKey(entry[1]) === titleKey(paper.title) ||
    [paper.publication, paper.fulltext].some(url => normalizedUrl(url) === normalizedUrl(entry[2])))) {
    throw new Error('This paper appears to be in the README already (matching DOI, title or link).');
  }
  const eol = readme.includes('\r\n') ? '\r\n' : '\n';
  const doiComment = paper.doi && paper.fulltext !== paper.publication ? `<!-- DOI: ${paper.doi} -->${eol}` : '';
  const link = paper.fulltext.replace(/\(/g, '%28').replace(/\)/g, '%29');
  const entry = `${doiComment}**[${escapeText(paper.title)}](${link})**  ${eol}` +
    `${escapeText(paper.authors)} (${paper.year}). *${escapeText(paper.journal.replace(/\.$/, ''))}*.  ${eol}` +
    `Setting: ${escapeText(paper.setting.replace(/\.$/, ''))}.${eol}${eol}`;
  let before = readme.slice(0, section.close);
  before = before.replace(/<!-- Add papers here using the template at the bottom of this file\. -->\s*$/, '');
  const updated = before + entry + readme.slice(section.close);
  return { paper, updated };
}

async function statusComment(github, repo, issue_number, message) {
  const comments = await github.paginate(github.rest.issues.listComments, { ...repo, issue_number, per_page: 100 });
  const existing = comments.find(comment => comment.user?.login === 'github-actions[bot]' && comment.body?.startsWith(STATUS));
  const body = `${STATUS}\n${message}`;
  if (existing) return github.rest.issues.updateComment({ ...repo, comment_id: existing.id, body });
  return github.rest.issues.createComment({ ...repo, issue_number, body });
}

async function run({ github, context, core, issueNumber }) {
  if (!Number.isSafeInteger(issueNumber) || issueNumber < 1) throw new Error('A valid issue number is required.');
  const repo = context.repo;
  try {
    const { data: issue } = await github.rest.issues.get({ ...repo, issue_number: issueNumber });
    if (issue.pull_request || issue.state !== 'open' || !issue.title.startsWith('[Paper]:')) {
      core.info('Only open paper-submission issues are processed.');
      return;
    }
    const branch = `codex/paper-${issueNumber}`;
    const proposals = await github.paginate(github.rest.pulls.list, {
      ...repo, state: 'all', head: `${repo.owner}:${branch}`, per_page: 100,
    });
    if (proposals.length) {
      const proposal = proposals[0];
      await statusComment(github, repo, issueNumber,
        `A proposed README update already exists: ${proposal.html_url}.\n\n` +
        'Edits to this form do not overwrite that proposal. Please ask the curator to check any changes against the proposal before accepting it.');
      return;
    }
    const { data: repository } = await github.rest.repos.get(repo);
    const base = repository.default_branch;
    const { data: ref } = await github.rest.git.getRef({ ...repo, ref: `heads/${base}` });
    const { data: file } = await github.rest.repos.getContent({ ...repo, path: 'README.md', ref: ref.object.sha });
    if (file.type !== 'file' || file.encoding !== 'base64') throw new Error('The README could not be read.');
    const { paper, updated } = prepare(Buffer.from(file.content, 'base64').toString('utf8'), issue.body);
    const { data: parent } = await github.rest.git.getCommit({ ...repo, commit_sha: ref.object.sha });
    const { data: tree } = await github.rest.git.createTree({
      ...repo, base_tree: parent.tree.sha,
      tree: [{ path: 'README.md', mode: '100644', type: 'blob', content: updated }],
    });
    const { data: commit } = await github.rest.git.createCommit({
      ...repo, message: `Propose paper from issue #${issueNumber}`, tree: tree.sha, parents: [ref.object.sha],
    });
    try {
      await github.rest.git.getRef({ ...repo, ref: `heads/${branch}` });
      // Recovery after a failed PR-creation request; no PR exists for this branch.
      await github.rest.git.updateRef({ ...repo, ref: `heads/${branch}`, sha: commit.sha, force: true });
    } catch (error) {
      if (error.status !== 404) throw error;
      await github.rest.git.createRef({ ...repo, ref: `refs/heads/${branch}`, sha: commit.sha });
    }
    const { data: proposal } = await github.rest.pulls.create({
      ...repo, base, head: branch,
      title: `Add paper: ${paper.title}`.slice(0, 240),
      body: `Adds one suggested paper to ${escapeText(paper.category)}.\n\nCloses #${issueNumber}\n\n` +
        `Publication: <${paper.publication}>\n\nFull text: <${paper.fulltext}>\n\n` +
        'Curator review:\n- [ ] Confirm the citation and study setting.\n' +
        '- [ ] Open the full text without payment or institutional sign-in.\n' +
        '- [ ] Confirm relevance to a public health decision and check for duplicates.\n\n' +
        'The submitter confirmed access; automation has not verified the paper or its licence. ' +
        'Accepting (merging) this proposal updates the public README.',
      maintainer_can_modify: true,
    });
    await statusComment(github, repo, issueNumber,
      `Your proposed README addition is ready for curator review: ${proposal.html_url}. ` +
      'The public reading list will change when the curator accepts it.');
    core.info(`Prepared ${proposal.html_url}`);
  } catch (error) {
    await statusComment(github, repo, issueNumber,
      'A README proposal could not be prepared. Please check the form fields and the Actions run. ' +
      'After correcting the form, edit the issue to retry. The curator can also run the workflow manually with this issue number.');
    throw error;
  }
}

module.exports = { ACCESS, FIELDS, categories, parseBody, prepare, run };
