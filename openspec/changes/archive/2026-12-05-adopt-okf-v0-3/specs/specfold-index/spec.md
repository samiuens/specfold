## MODIFIED Requirements

### Requirement: Root frontmatter
The bundle-root `index.md` SHALL start with a frontmatter block with `okf_version: "0.3"`. When the existing root frontmatter parses to a mapping, `okf_version` SHALL be set to `"0.3"`, or added as the first key when missing, and every other key SHALL keep its value, order, quoting and comments. Frontmatter that does not parse to a mapping SHALL be replaced by `okf_version: "0.3"` alone. Folder indexes SHALL have no frontmatter.

#### Scenario: Root index frontmatter
- **WHEN** `specfold index` runs on a bundle whose root index has no frontmatter
- **THEN** the root `index.md` starts with `---`, `okf_version: "0.3"`, `---`

#### Scenario: Older version bumped
- **WHEN** the root `index.md` frontmatter is `okf_version: "0.2"` and `specfold index` runs
- **THEN** the root `index.md` frontmatter is `okf_version: "0.3"`

#### Scenario: Bundle metadata kept
- **WHEN** the root `index.md` frontmatter holds `okf_version: "0.2"`, `title: Acme knowledge` and `license: Apache-2.0`, and `specfold index` runs
- **THEN** the new root `index.md` frontmatter holds `okf_version: "0.3"`, `title: Acme knowledge` and `license: Apache-2.0` in that order, and the body is regenerated

#### Scenario: Missing version inserted first
- **WHEN** the root `index.md` frontmatter holds only `title: Acme knowledge` and `specfold index` runs
- **THEN** the frontmatter holds `okf_version: "0.3"` followed by `title: Acme knowledge`

#### Scenario: Comments kept
- **WHEN** the root `index.md` frontmatter holds `okf_version: "0.2"  # bumped by index` and `license: Apache-2.0  # SPDX`, and `specfold index` runs
- **THEN** `okf_version` is `"0.3"` and the line `license: Apache-2.0  # SPDX` is unchanged

#### Scenario: Unparseable root frontmatter
- **WHEN** the root `index.md` frontmatter is not valid YAML and `specfold index` runs
- **THEN** the root `index.md` frontmatter is `okf_version: "0.3"` alone

#### Scenario: Check accepts kept metadata
- **WHEN** `specfold index` has just written a root index whose frontmatter holds `title` and `license`, and `specfold index --check` runs
- **THEN** the check reports the root index as up to date and exits with 0
