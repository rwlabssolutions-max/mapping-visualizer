# Transformation & Mapping Visualizer — Design Spec

**Date:** 2026-05-18  
**Status:** Approved  
**Stack:** Electron 31 · React 18 · Zustand 4 · Tailwind 3 · TypeScript · electron-vite

---

## 1. Purpose

A desktop tool for building, verifying, and demonstrating document transformation pipelines. Users define mapping rules that transform a source document (e.g. a CRM payload) into a target document (e.g. an ERP payload), then step through the transformation field-by-field to confirm the output matches expectations.

**Primary workflow:** Re-enter or import an existing mapping spec → paste a sample source document → paste an expected "golden" output → switch to Verify mode to confirm every field passes.

**Secondary workflow:** Build a pipeline from scratch for demos or exploratory mapping work.

---

## 2. Layout

```
┌──────────────────────────────────────────────────────────────────┐
│  [T] Project Name    [Build ●][Verify]    [Import spec] [Load] [Save] │
├─────────────┬──────────────────┬──────────────────┬──────────────┤
│  Sidebar    │  Before          │  Step N          │  After       │
│  (140px)    │  (flex-1)        │  (38%)           │  (flex-1)    │
│             │                  │                  │              │
│ ⬚ Source   │  All fields      │  Operation type  │  All fields  │
│ ● 1·Name   │  Inputs: amber   │  Inputs/output   │  Changed:    │
│ ○ 2·Status │  Others: faded   │  Live preview    │  green       │
│ ○ 3·Amt    │                  │  Edit/Disable/   │  Others:     │
│ ◼ Final    │                  │  Delete          │  faded       │
│             │                  │  (Build mode)    │              │
│ ──────────  │                  │  Read-only       │  Verify mode:│
│ Lookup Tbls │                  │  (Verify mode)   │  Actual|Gold │
│ ⊞ StatusMap│                  │                  │  ✓/✗ per row │
│ + Add table │                  │                  │              │
│ ──────────  │                  │                  │              │
│  ◀ 1/3 ▶  │                  │                  │              │
└─────────────┴──────────────────┴──────────────────┴──────────────┘
```

The existing bottom tab panel (Quality Checks / Lookup Store) is removed. Lookup tables move into the sidebar. Quality check results surface inline in Verify mode.

---

## 3. Sidebar

### Pipeline steps

- Vertical list of all steps. Clicking any step makes it the active step.
- Active step: blue highlight (Build) or purple (Verify).
- In Verify mode each step is tinted by its check result:
  - Green border: all checks on the field this step produces are passing.
  - Red border + ✗: at least one check on this step's output is failing.
  - Neutral: no check covers this step's output field.
- **"⬚ Source"** item at top — clicking opens the source paste area. Shows field count once loaded.
- **"◼ Final"** item at bottom — shows the fully-transformed document.
- **"+ Add Step"** button at top-right of sidebar header.
- **◀ / ▶** prev/next navigation at the very bottom of the sidebar. Shows `N / Total` counter.

### Lookup tables

- Listed below a divider, under a "Lookup Tables" heading.
- Click a table name → opens the table editor modal.
- **"+ Add table"** link.

---

## 4. Build Mode

### Before panel

- Displays the document state **before** the current step executes.
- All fields are shown. Fields that are **inputs** to the current step are highlighted amber (`bg-yellow-100 border-yellow-300`). All other fields are faded (`text-slate-300`).
- Footer: `N fields · M used by this step`.

### Step panel (blue tint)

- Header: step number, step name, operation type badge.
- Body: operation-specific summary (inputs, output field, any config — separator, operator, table name, etc.).
- **Live preview**: computed value for the output field given the current source document. Updates reactively.
- Footer actions: **Edit** (opens rule-builder modal) · **Disable/Enable** · **Delete**.

### After panel

- Displays the document state **after** the current step executes.
- All fields shown. The field **produced or overwritten** by this step is highlighted green (`bg-green-50 border-green-400`, bold). All others are faded (`text-slate-300`).
- Footer: `N fields · 1 new/changed this step`.

### Rule-builder modal

Unchanged from existing implementation. Supports all eight operation types (see §8). Provides a live preview of the output value computed against the current document state.

---

## 5. Verify Mode

### Activating

Toggle in the header. If no golden document is loaded, a prompt nudges the user to paste one.

### Summary strip

Appears below the header bar (not present in Build mode):

```
Final result:  ✓ 4 pass   ✗ 1 fail   statusCode: got "active" expected "ACTIVE"   [+ Add check]
```

### Step panel (purple tint, read-only)

Same information as Build mode but with no Edit/Delete/Disable actions. A "read-only" badge appears in the header.

### After panel — Actual | Golden split

The After panel divides into two equal sub-columns:

```
┌─────── Actual ───────┬─────── Golden ───────┐
│ fullName: Alice Smith │✓│ fullName: Alice Smith│
│ firstName: Alice      │–│ firstName: Alice     │
│ statusCode: (step 4)  │–│ statusCode: ACTIVE   │
│ statusCode: active    │✗│ statusCode: ACTIVE   │  ← when on step 4+
└──────────────────────┴─┴──────────────────────┘
```

The rows shown are all fields that exist in the **final output document**. The Actual column shows each field's value in the document **at the current step** — if the field has not been produced yet it shows `(not yet — step N)` in grey. The Golden column always shows the expected final value.

- **✓**: actual (at current step) equals expected.
- **✗**: mismatch — row highlighted red.
- **–**: no check defined for this field (not in golden doc).
- Grey italic `(not yet — step N)`: field not yet produced at this step.
- Footer: `✓ N  ✗ N` count, based on fields that have been produced so far.

### Golden document

- **"Paste golden doc ↓"** button in the header, visible only in Verify mode.
- Clicking opens a slide-down overlay (does not replace any panel).
- Overlay contains: a textarea, **"Load & generate checks"** button, **"Upload file"** button, **"Cancel"** link.
- After loading: header shows `Golden: N checks ✓  [replace]`.
- Parsing: same formats as source doc (JSON, flat key=value, key: value). Nested JSON flattened.
- Each field in the golden doc generates one **equals** check against the final output document.
- Re-loading replaces auto-generated checks; manually added checks survive.

### Manual quality checks

- Added via **"+ Add check"** in the summary strip.
- Fields: field name (free-text or dropdown of final-doc fields), operator, expected value.
- Operators: `equals` · `not_equals` · `contains` · `starts_with` · `ends_with` · `greater_than` · `less_than` · `is_empty` · `is_not_empty`.
- All checks (auto + manual) run against the **final output document** only.

---

## 5b. "Final" step

When **"◼ Final"** is selected in the sidebar:

- **Build mode**: Before and After panels both show the fully-transformed document (all fields, no fading — this is the finished result). The Step panel shows a summary card: total field count, step count, list of all output fields produced.
- **Verify mode**: the Step panel shows the overall check summary (same as the summary strip but expanded). The After panel shows the full Actual|Golden split across all final fields. This is the canonical "did everything pass?" view.

---

## 6. Source Document Input

- Clicking **"⬚ Source"** in the sidebar (or the empty-state CTA) replaces the three main panels with a full-width paste area.
- Textarea with placeholder showing all supported formats.
- **"Parse & load ↵"** button (also triggered by Ctrl/Cmd+Enter).
- On success: returns to the step view; sidebar Source item shows `5 fields`.
- A small **"edit ✎"** link next to "Source" in the sidebar re-opens the textarea.
- Supported formats: JSON object, JSON array (each item becomes `0.field`, `1.field` …), `key=value` per line, `key: value` per line. Nested JSON is dot-flattened (`address.city`).

---

## 7. Rule Import

### Import button

A persistent **"Import spec"** button sits in the header (green, between Load and Save). Clicking opens a slide-down overlay (same pattern as the golden doc overlay):

- Textarea for pasting a rule document.
- **"Parse & import"** button.
- **"Upload file"** button (accepts `.mapping.yaml`, `.mapping.md`, `.yaml`, `.md`, `.json`).
- **"Cancel"** link.

Import is **additive by default**: it replaces the pipeline steps, lookup tables, and any quality checks tagged `source: 'manual'` or `source: 'spec'`. Quality checks tagged `source: 'golden'` (auto-generated from the golden document) are preserved. The source document and golden document are also preserved. A checkbox — **"Replace entire project"** — replaces everything including the source and golden documents.

Supported formats: Mapping Markdown (`.mapping.md`), Mapping YAML (`.mapping.yaml`), legacy project JSON.

---

## 8. Operation Types

| Type | Badge | Summary |
|---|---|---|
| `copy` | `→ copy` | Copies a source field to the output field. Can rename. |
| `concat` | `⊕ concat` | Joins multiple fields with a separator string. |
| `lookup` | `⌕ lookup` | Maps a source field's value through a lookup table. Supports a default. |
| `conditional` | `? cond` | If/else: evaluates a condition on a field, returns one of two values. Values may reference fields with `@fieldName` prefix. |
| `math` | `± math` | Arithmetic between a field and either a literal number or another field. Operators: `+` `-` `*` `/`. |
| `string_transform` | `Aa str` | Applies a single transform: `upper` `lower` `trim` `reverse` `length`. |
| `split` | `÷ split` | Splits a field on a delimiter and extracts one part by index (0-based). |
| `expression` | `{} expr` | Arbitrary JavaScript expression. `fields` = current document object, `tables` = lookup tables as `{ tableName: { key: value } }`. |

---

## 9. Persistence

### Project file (`.tmv.json`)

Extends the existing `ProjectData` schema with one new field:

```typescript
interface ProjectData {
  version: '1.0'
  projectName: string
  sourceText: string
  goldenText: string          // NEW — raw text of the golden document
  pipeline: TransformationStep[]
  lookupTables: LookupTable[]
  qualityChecks: QualityCheck[]
}
```

### File dialogs

- Electron: native `dialog.showSaveDialog` / `dialog.showOpenDialog`.
- Browser fallback: `<a download>` for save, `<input type="file">` for load.

---

## 10. Rule Document Format Specification

This section defines the canonical format for mapping rule documents. It is intended to be read by AI systems generating rule documents from external sources (GitHub repos, mapping specs, data dictionaries) and by humans writing rules by hand.

### 10.1 Two formats, one source of truth

| Format | Extension | Purpose |
|---|---|---|
| **Mapping Markdown** | `.mapping.md` | Authored format. Human-readable, AI-generated, reviewable in GitHub/Notion/Confluence. |
| **Mapping YAML** | `.mapping.yaml` | Machine-precise export. 1:1 with internal data model. Generated by the tool on export. |

The tool imports either format. Humans and AI systems write Markdown. The tool can export YAML for precision round-trips.

---

### 10.2 Mapping Markdown grammar

A Mapping Markdown file is a standard Markdown document with a defined heading structure. Sections may appear in any order. The parser is tolerant: unknown headings and extra content are ignored.

#### Full example

````markdown
# Mapping: Customer Integration
version: 1.0
description: Maps CRM customer records to ERP ingest format.
source: CRM export (Salesforce)
target: ERP ingest API (SAP)

## Steps

| # | Output Field | Operation | Details |
|---|---|---|---|
| 1 | fullName | concat | fields=firstName lastName, separator=" " |
| 2 | statusCode | lookup | source=status, table=StatusMap, default=UNKNOWN |
| 3 | totalAmount | math | field1=amount, operator=*, operand=1.2 |
| 4 | nameUpper | string_transform | source=fullName, transform=upper |
| 5 | domain | split | source=email, delimiter=@, index=1 |
| 6 | customerId | copy | source=id |
| 7 | label | conditional | source=status, if=equals active, then=Premium Customer, else=Standard |
| 8 | derivedCode | expression | `fields["statusCode"] + "-" + fields["domain"]` |

## Lookup Tables

### StatusMap
| Key | Value |
|-----|-------|
| active | ACTIVE |
| inactive | INACTIVE |
| pending | PENDING |

## Quality Checks
- `fullName` is not empty
- `statusCode` equals "ACTIVE"
- `totalAmount` greater than 0
- `domain` contains "."
- `customerId` is not empty
````

#### Section: document header

The H1 heading provides the mapping name. Optional metadata key-value pairs may follow on subsequent lines (not a code block — plain text):

```
# Mapping: <name>
version: <semver>
description: <free text>
source: <free text — origin system>
target: <free text — destination system>
```

All metadata fields are optional. The name after `# Mapping:` is required.

#### Section: Steps (`## Steps`)

A Markdown table with columns `#`, `Output Field`, `Operation`, `Details`. The `#` column is for readability only — steps are executed top-to-bottom in table order.

**Operation values** (case-insensitive):

| Operation | Required Details keys | Optional Details keys |
|---|---|---|
| `copy` | `source=<field>` | — |
| `concat` | `fields=<f1> <f2> …` (space-separated) | `separator=<string>` (default `" "`) |
| `lookup` | `source=<field>`, `table=<tableName>` | `default=<string>` |
| `conditional` | `source=<field>`, `if=<operator> <value>`, `then=<value>`, `else=<value>` | — |
| `math` | `field1=<field>`, `operator=<+\|-\|*\|/>`, `operand=<number>` | `operandField=<field>` (mutually exclusive with `operand`) |
| `string_transform` | `source=<field>`, `transform=<upper\|lower\|trim\|reverse\|length>` | — |
| `split` | `source=<field>`, `delimiter=<string>`, `index=<int>` | — |
| `expression` | A backtick-quoted JS expression | — |

**Conditional operators** (used in `if=` clause):

`equals` · `not_equals` · `contains` · `starts_with` · `ends_with` · `greater_than` · `less_than` · `is_empty` · `is_not_empty`

For `is_empty` / `is_not_empty` no value is needed: `if=is_empty`.

`then=` and `else=` values may reference other fields with an `@` prefix: `then=@firstName`.

Values in `if=`, `then=`, and `else=` that contain spaces must be quoted with double quotes: `then="Premium Customer"`. Unquoted values are treated as a single token. The `@` field-reference prefix may be used inside quotes: `then="@firstName"`.

#### Section: Lookup Tables (`## Lookup Tables`)

Each table is an H3 heading followed by a two-column Markdown table with headers `Key` and `Value`:

```markdown
### TableName
| Key | Value |
|-----|-------|
| key1 | value1 |
| key2 | value2 |
```

Table names must be unique within the document. Table names are referenced by exact string match in step `table=` details.

#### Section: Quality Checks (`## Quality Checks`)

Bullet list. Each item has the form:

```
- `<fieldName>` <operator> [<expected>]
```

Supported forms:

```markdown
- `fieldName` equals "expected value"
- `fieldName` not equals "expected value"
- `fieldName` contains "substring"
- `fieldName` starts with "prefix"
- `fieldName` ends with "suffix"
- `fieldName` greater than 0
- `fieldName` less than 100
- `fieldName` is empty
- `fieldName` is not empty
```

String values may be quoted with `"` or unquoted. Backtick-quoting around the field name is conventional but not required.

---

### 10.3 Mapping YAML schema

The tool exports this format when the user clicks **"Export as YAML"**. It is also valid for import.

```yaml
# .mapping.yaml — machine-precise rule document
name: "Customer Integration"
version: "1.0"
description: "Maps CRM customer records to ERP ingest format."
source: "CRM export (Salesforce)"
target: "ERP ingest API (SAP)"

steps:
  - name: "Full Name"
    output: fullName
    op: concat
    fields: [firstName, lastName]
    separator: " "

  - name: "Status Code"
    output: statusCode
    op: lookup
    source: status
    table: StatusMap
    default: UNKNOWN

  - name: "Total Amount"
    output: totalAmount
    op: math
    field1: amount
    operator: "*"
    operand: 1.2           # number literal; use operandField for a field reference

  - name: "Name Upper"
    output: nameUpper
    op: string_transform
    source: fullName
    transform: upper       # upper | lower | trim | reverse | length

  - name: "Email Domain"
    output: domain
    op: split
    source: email
    delimiter: "@"
    index: 1               # 0-based

  - name: "Customer ID"
    output: customerId
    op: copy
    source: id

  - name: "Label"
    output: label
    op: conditional
    source: status
    if_operator: equals    # equals | not_equals | contains | starts_with |
    if_value: active       #   ends_with | greater_than | less_than |
    then: "Premium Customer"  #   is_empty | is_not_empty
    else: "Standard"       # prefix with @ to reference a field: "@otherField"

  - name: "Derived Code"
    output: derivedCode
    op: expression
    code: 'fields["statusCode"] + "-" + fields["domain"]'

lookup_tables:
  StatusMap:
    active: ACTIVE
    inactive: INACTIVE
    pending: PENDING

checks:
  - field: fullName
    op: is_not_empty

  - field: statusCode
    op: equals
    expected: "ACTIVE"

  - field: totalAmount
    op: greater_than
    expected: 0

  - field: domain
    op: contains
    expected: "."
```

**YAML schema rules:**

- `name`, `version`, `description`, `source`, `target` — all optional strings at the root.
- `steps` — required array. Each step requires `output` and `op`. All other keys depend on the operation type (see table in §10.2).
- `lookup_tables` — optional object. Keys are table names; values are key→value string maps.
- `checks` — optional array. Each check requires `field` and `op`. `expected` is required for all operators except `is_empty` / `is_not_empty`.
- For `math`, use `operand` (number) or `operandField` (field name) for the second operand.
- For `conditional`, use `then` and `else` for literal values. Prefix with `@` to reference another field.

---

### 10.4 AI generation guide

This section is written for AI systems generating a mapping rule document. Follow these instructions to produce a valid `.mapping.md` file.

#### Input sources

The AI may receive any combination of:

| Source type | What to extract |
|---|---|
| **GitHub repository** | Source and target data models (TypeScript interfaces, JSON schemas, database migrations, OpenAPI specs). Any existing transformation code (mappers, adapters, serializers). Any test fixtures with sample data. |
| **Mapping specification document** | A human-written document (Word, PDF, Confluence page, spreadsheet) describing which source fields map to which target fields and how. |
| **Manual description** | A plain-English or bullet-point description of the desired transformation. |
| **Sample documents** | A source document and an expected target document — derive the transformation by comparing them field-by-field. |

#### Generation steps

1. **Identify source fields.** List every field that exists in the source document. Include nested paths using dot notation (e.g. `address.city`).

2. **Identify target fields.** List every field that must exist in the output document.

3. **For each target field, determine the operation:**
   - If it exists unchanged in the source → `copy`
   - If it is a concatenation of source fields → `concat`
   - If it is a code/value translation (e.g. `active` → `ACTIVE`) → `lookup` (define the table)
   - If it depends on a condition → `conditional`
   - If it is arithmetic → `math`
   - If it is a string case/trim/slice operation → `string_transform` or `split`
   - If it requires logic not expressible above → `expression`

4. **Define lookup tables** for any value-mapping operations. Use exact source values as keys and exact target values as values.

5. **Write quality checks** for every output field that has a deterministic expected value, plus any structural invariants (not-empty, range checks).

6. **Output the Mapping Markdown** following §10.2. Do not omit the `## Steps` table. Do not add extra columns to the table.

#### Generation prompt template

When invoking an AI to generate a rule document, use this prompt structure:

```
You are generating a mapping rule document in Mapping Markdown format.

## Source schema
<paste source JSON schema, TypeScript interface, or sample document>

## Target schema
<paste target JSON schema, TypeScript interface, or sample document>

## Mapping rules
<paste any existing spec, mapper code, or plain-English description>

## Instructions
Generate a complete `.mapping.md` file following the Mapping Markdown grammar.
- Include every target field as a step.
- Define lookup tables for all value translations.
- Add quality checks for all output fields with deterministic values.
- Use "expression" only when no simpler operation applies.
- Do not include source fields that pass through unchanged unless they are explicitly required in the target schema.
```

#### Validation checklist

Before importing a generated document, verify:

- [ ] Every target field appears as exactly one step `Output Field`.
- [ ] Every `table=` reference in a step has a corresponding `### TableName` section.
- [ ] No step references a source field that doesn't exist in the source schema.
- [ ] `expression` steps contain valid JavaScript (no `import`, no `require`, no side effects).
- [ ] Quality check operators match the supported list in §10.2.

---

## 11. Data model changes

### `ProjectData` (extend existing)

```typescript
interface ProjectData {
  version: '1.0'
  projectName: string
  sourceText: string
  goldenText: string     // raw pasted text of the golden document (new)
  pipeline: TransformationStep[]
  lookupTables: LookupTable[]
  qualityChecks: QualityCheck[]
}
```

### `QualityCheck` (extend existing — tag source)

```typescript
interface QualityCheck {
  id: string
  name: string
  field: string
  operator: CheckOperator
  expectedValue: string
  source: 'golden' | 'spec' | 'manual'
  // 'golden' — auto-generated from golden document; replaced when golden doc is reloaded
  // 'spec'   — imported from a .mapping.md / .mapping.yaml file; replaced on re-import
  // 'manual' — added by the user in the UI; replaced on re-import, preserved on golden reload
}
```

### `AppState` additions (Zustand store)

```typescript
goldenText: string
setGoldenText: (text: string) => void   // parses, generates golden checks, sets goldenText
currentMode: 'build' | 'verify'
setMode: (mode: 'build' | 'verify') => void
```

---

## 12. What is discarded from the existing implementation

| Existing | Replaced by |
|---|---|
| Bottom tab panel (Quality Checks / Lookup Store) | Quality checks inline in Verify mode; lookup tables in sidebar |
| Fixed 3-column layout with 45% pipeline panel | 140px sidebar + flex step view |
| Breadcrumb strip + bottom Prev/Next in pipeline panel | Sidebar step list + bottom Prev/Next |
| `SourceDocument` component (always-visible left panel) | Source accessed via sidebar item; Before panel shows relevant state |
| All fields fully visible in Output panel | Faded approach — step-relevant fields prominent, rest ghost grey |
| No golden document support | `goldenText` field in state + Verify mode |
| No rule import | Import spec button + Markdown/YAML parser |

The existing `transformationEngine.ts`, `documentParser.ts`, all operation types, the rule-builder modal, and the `ProjectData` JSON format are retained with minimal changes.

---

## 13. Open questions (not blocking implementation)

- **Export as YAML**: should the tool provide a one-click YAML export of the current pipeline? (Likely yes — useful for sharing.)
- **Step name auto-suggest**: when adding a step, should the output field name be pre-filled from the operation config? The current code does `Set ${outputField}` — keep or improve.
- **Faded field threshold**: at what field count does fading become noise vs helpful? Consider a toggle ("Show all fields") if the document has > 20 fields.
