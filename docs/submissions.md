# Workshop paper submissions

Participants use the **Suggest a paper** link in the README. They need a GitHub account and must be signed in, but do not need repository editing access. The repository must be public and have Issues enabled.

The form collects the publication link, optional separate open full-text link, disease or methods category, full title, author citation, year, journal and setting. Participants also explain the public health decision or methodological application and confirm that they opened a legally available full text without payment or institutional sign-in. Submissions must be published journal articles; the Kleynhans preprint already in the collection is a specific curator-selected exception. Disease case studies should use a transmission model; economic evaluations without a transmission model are outside scope. Modelling and surveillance methods papers may use statistical approaches supporting infectious disease surveillance and modelling. The decision/method explanation stays in the submission; it is not added to the README.

Only populated sections appear in the README and form. If a disease or method is missing, participants can open a general issue requesting a new section. The curator can add it when adding a verified paper, then regenerate the form. Methods papers are listed once by method rather than duplicated under each disease; for example, McGough et al. is under Modelling and surveillance methods — Nowcasting.

On submission, GitHub Actions validates the fields, checks for an existing DOI, title or link, and prepares a pull request containing a README addition in the selected section. A pull request is a proposed change for the curator to review. Nothing is automatically merged into the public list.

## Enable the form and automation

1. Commit and push the updated README, `docs/`, `scripts/` and `.github/` files from RStudio to the repository's default branch. The form and workflow are not live until these files are on GitHub.
2. In the repository's **Settings → General → Features**, ensure **Issues** is enabled.
3. In **Settings → Actions → General**, allow the GitHub-maintained actions used by the workflow. Under **Workflow permissions**, enable **Allow GitHub Actions to create and approve pull requests**, then save. The workflow requests its own required permissions; a personal access token is not needed. The workflow creates proposals but does not approve or merge them.
4. Open the README's **Suggest a paper** link while signed in and check the form. Submit a new, verified paper as the first end-to-end check; the automation must create a proposal before the workshop link is advertised. Local tests cannot confirm repository settings or GitHub's live service.

If a repository or organisation policy blocks workflow permissions, GitHub will show the failure in the Actions run. The submitted issue remains available for manual curation.

## Review a suggestion

1. Follow the proposal link posted under the submitted issue.
2. Check the citation, country or modelled setting, relevance, and duplicates. Open the full-text link without institutional sign-in. The automation checks formatting and duplicates; it does not independently verify access, licences or scientific suitability.
3. Make corrections in the proposed README change if needed.
4. Select **Merge pull request** to accept the addition. The README updates and the associated issue closes. Close the proposal without merging if it should not be added.

Invalid or incomplete submissions receive a status comment. Correct the issue's fields and save the edit to retry. A curator can also use **Actions → Prepare paper submission → Run workflow**, entering the issue number. If a proposal already exists, later edits to the issue do not overwrite the proposal; the curator should apply corrections there. A closed or merged proposal is not recreated automatically.

If two proposals change the same part of the README, GitHub may ask the curator to resolve a merge conflict before accepting the second one.

## Local checks and maintaining categories

The README remains the editable bibliography. The dropdown is generated from its existing disease-family and pathogen headings. After adding or renaming a pathogen, run:

```text
node scripts/sync-paper-form.cjs
```

Then include the updated form in the same commit. To run the local checks:

```text
node --test scripts/paper-submission.test.cjs
node scripts/sync-paper-form.cjs --check
```

The issue form uses JSON syntax inside a `.yml` file; JSON is valid YAML. The submission code runs from the default branch, treats participant entries as text, never runs participant code or fetches their URLs, and writes only a proposed README change on its own branch.

References: [GitHub issue forms](https://docs.github.com/en/communities/using-templates-to-encourage-useful-issues-and-pull-requests/syntax-for-issue-forms), [GitHub Actions permissions](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-github-actions-settings-for-a-repository).
