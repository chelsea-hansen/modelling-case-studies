'use strict';

// Regenerate the dropdown after changing README pathogen or methods sections.
const fs = require('node:fs');
const path = require('node:path');
const { ACCESS, FIELDS, categories } = require('./paper-submission.cjs');
const root = path.resolve(__dirname, '..');
const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
const body = [{
  type: 'markdown',
  attributes: { value: 'Suggest a published, open access paper for the reading collection: a transmission modelling case study for a disease section, or a paper for the Modelling and surveillance methods section. Methods papers should support infectious disease surveillance or modelling. Preprints and economic evaluations without a transmission model are outside scope. A GitHub account is enough; editing access is not needed. Your suggestion will be prepared as a README update for curator review. Please do not upload a PDF.' },
}];
function input(id, description, placeholder, required = true) {
  body.push({ type: 'input', id, attributes: { label: FIELDS[id], description, placeholder }, validations: { required } });
}
input('publication', 'DOI link or stable publication page. Use a complete https:// link.', 'https://doi.org/10.xxxx/example');
input('fulltext', 'A legal publisher or repository full-text link. Leave blank only if the publication link above opens the full text without payment or institutional sign-in.', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC.../', false);
body.push({ type: 'dropdown', id: 'category', attributes: { label: FIELDS.category, description: 'Choose a disease section or methods topic. If your topic is not listed, open a general issue to suggest a new section.', options: categories(readme).map(item => item.category) }, validations: { required: true } });
input('title', 'Copy the complete published title.', 'Full paper title');
input('authors', 'Use the first author and et al.; for one or two authors, use the actual author name(s).', 'Hodgson et al.');
input('year', 'Use the year of the journal issue where available.', '2024');
input('journal', 'Use the full journal name.', 'BMC Medicine');
input('setting', 'Country or geographic setting modelled, not the authors’ affiliations. For generic simulations, say not country-specific.', 'Kenya and South Africa');
body.push({ type: 'textarea', id: 'decision', attributes: { label: FIELDS.decision, description: 'Briefly describe the decision this model informs, or how a method supports infectious disease surveillance or modelling (for curator review only).', placeholder: 'For example, choosing between immunisation strategies, or correcting reporting delays for outbreak surveillance.' }, validations: { required: true } });
body.push({ type: 'checkboxes', id: 'access', attributes: { label: FIELDS.access, options: [{ label: ACCESS, required: true }] } });
const form = { name: 'Suggest a paper', description: 'Suggest an open access modelling case study for the reading list.', title: '[Paper]: ', body };
// JSON is valid YAML and preserves punctuation in category names unambiguously.
const target = path.join(root, '.github', 'ISSUE_TEMPLATE', 'paper-submission.yml');
fs.mkdirSync(path.dirname(target), { recursive: true });
const output = JSON.stringify(form, null, 2) + '\n';
if (process.argv.includes('--check')) {
  if (fs.readFileSync(target, 'utf8') !== output) throw new Error('The form is out of date. Run node scripts/sync-paper-form.cjs.');
  console.log('The submission form matches all README disease and methods categories.');
} else {
  fs.writeFileSync(target, output);
  console.log(`Updated the submission form with ${categories(readme).length} disease and methods categories.`);
}
