# SHOWHOW Work Spec

A small, dependency-free toolkit for representing work instructions as
versionable JSON. It validates stable step identities, creates canonical
SHA-256 hashes, produces structural diffs, and flags removed safety or quality
constraints. It also includes a model-neutral AI drafting layer for converting
notes or transcripts into a first-pass work spec.

## Try SHOWHOW

Turn real work videos into AI-assisted work analysis and visual work
instructions with the production service:

- **SHOWHOW:** [Try the production service](https://showhow.emplif.ai/?src=github-oss)
- **How the manufacturing AI agent works:**
  [Recursive improvement with human approval](https://showhow.emplif.ai/manufacturing-ai-agent/?src=github-oss)
- **Implementation support:** We can help with evaluation, local setup,
  self-hosted or on-premises deployment planning, and integration with your
  workflow. [Contact EmplifAI](https://emplif.ai/contact)

日本語での導入相談にも対応しています。作業動画からの手順書作成をすぐに試す場合は
[SHOWHOW本番サービス](https://showhow.emplif.ai/?src=github-oss)へ。ローカル環境の立ち上げ支援、
オンプレミス構成、既存システムとの連携については
[お問い合わせフォーム](https://emplif.ai/contact)からご相談ください。

The format is useful for manufacturing, logistics, training, audits, and any
workflow where a changed instruction should be reviewed as structured data
rather than as a block of text.

## Try it

Node.js 20 or newer is required.

```sh
npm test
node ./bin/showhow-work-spec.js validate ./examples/assembly.json
node ./bin/showhow-work-spec.js hash ./examples/assembly.json
```

Compare two revisions:

```sh
node ./bin/showhow-work-spec.js diff before.json after.json
node ./bin/showhow-work-spec.js safety before.json after.json
```

The `safety` command exits with status 2 when a safety or quality constraint
was removed, making it suitable for CI.

## AI-assisted draft generation

Use a local or hosted OpenAI-compatible chat endpoint. For example, with a
local endpoint at `http://localhost:11434/v1`:

```sh
export SHOWHOW_AI_MODEL=your-model-name
node ./bin/showhow-work-spec.js generate notes.txt draft.json
```

For another compatible endpoint, also set `SHOWHOW_AI_BASE_URL` and, when
needed, `SHOWHOW_AI_API_KEY`. The CLI refuses to overwrite an existing output
file.

You can use any model SDK by supplying your own adapter:

```js
import { generateWorkSpecDraft } from "@emplifai/showhow-work-spec";

const draft = await generateWorkSpecDraft({
  sourceText: transcript,
  processId: "assembly-line-1",
  generate: async ({ system, user }) => yourModelCall({ system, user }),
});
```

AI output is an unapproved draft. Review it against the real work, safety
requirements, and local rules before operational use. Do not send confidential
or personal data to a model provider unless you are authorized to do so and
have accepted that provider's data-handling terms.

## JavaScript API

```js
import {
  checkSafetyRegressions,
  diffWorkSpecs,
  hashWorkSpec,
  validateWorkSpec,
} from "@emplifai/showhow-work-spec";

const validation = validateWorkSpec(spec);
const fingerprint = hashWorkSpec(spec);
const changes = diffWorkSpecs(previousSpec, spec);
const safety = checkSafetyRegressions(previousSpec, spec);
```

The complete JSON Schema is in
[`schema/work-spec-v1.schema.json`](./schema/work-spec-v1.schema.json), and an
anonymous example is in [`examples/assembly.json`](./examples/assembly.json).

## What this project does not include

This repository contains the portable format, local validation tools, and a
text-to-draft AI adapter. It does not include hosted storage, user accounts,
video processing, managed approval workflows, or deployments.

If you want to turn real work videos into reviewable visual instructions, see
[SHOWHOW](https://showhow.emplif.ai/).

## License and brand

The source code and schema are licensed under Apache-2.0. The SHOWHOW name and
logos are trademarks of EmplifAI and are not granted under that license. You
may accurately state compatibility with the format, but please do not imply
endorsement or operate a service under the SHOWHOW name.

Contributions are welcome. By submitting a contribution, you agree that it may
be distributed under the Apache-2.0 license.
