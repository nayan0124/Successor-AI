# Successor AI

**What leaves with your most experienced teammate?** Explore a handover through a 3D map, find missing context in past decisions and practise a shift without the expert.

[Open the simulator](https://nayan0124.github.io/Successor-AI/) · [Example CSV](./sample.csv)

## Try a handover

1. Start with Maya in order operations, Arjun in cloud operations or Sara in customer support. Each role has 144 fictional cases.
2. Choose **Simulate departure**. The knot scatters as the model replays decisions using only the fields a new teammate can see. Drag to rotate it or use the arrow keys. Pause and expand are available on the map.
3. In **Discover**, open **Address changes** for Maya. Compare delivery speed with pickup scan. Examine two cases and the rule the decision tree learned. Record a reason or exception and save the clue.
4. In **Practice**, make six decisions without seeing the answers. After each one, compare your choice with the recorded action.
5. In **Playbook**, review rules and interface suggestions. Download the handover as a text report. The guided demo has Back and Next controls and does not save rules.

## Run it locally

Open `index.html` with the other files in the same folder. No package installation, account or API key is needed. To serve over HTTP from this directory, run `python -m http.server 8000 --bind 127.0.0.1` and open [localhost](http://127.0.0.1:8000/).

Run the tests with Node.js 20 or newer using `node --test engine.test.cjs`.

## Use your own cases

Open **Import CSV → Choose CSV → Review your file**. Use UTF-8 exports from Excel, Sheets, or a CRM. Comma, semicolon and tab delimiters are supported when the first row provides the column names. Native Excel files, PDFs, and online CRM connections are not supported.

- **Lead list:** see missing cells by column and exact repeat rows. Download a plain-text file check. This does not deduplicate contacts, predict lead quality or change records.
- **Decision history:** open **Use a decision log** and confirm the column roles. Select one Recorded decision, at least one Extra detail to compare, and optionally a Workflow and Already visible details. Put older cases first within each workflow. Sample-format headers are automatically suggested, never submitted without confirmation.

| Column | Meaning | Example |
| --- | --- | --- |
| `task` | Workflow name | Address changes |
| `action` | Recorded expert decision | Contact courier |
| `shown_order_status` | A detail already visible | Packed |
| `check_pickup_scan` | A possible missing detail | Scanned |

Decision analysis requires at least 12 rows and 2–8 distinct decisions per workflow. Use short categorical values (80 characters per mapped cell; up to 12 distinct values per clue). Missing context values are treated as Unknown. File limits: 5,000 rows, 16 columns, 2 MB, and 2,048 characters per cell in the file check.

Use authorised, de-identified records. Don't include contact details or confidential notes. Exclude personal identifiers, outcome fields and data collected after the decision. The app runs entirely in the browser and makes no API requests. Imported cases and notes are held in tab memory only. Export before switching datasets or refreshing. Fictional playbooks use local storage when available.

## How the model works

For each workflow the engine sets the last quarter of cases aside, rounding the training count down. It fits a categorical decision tree using visible fields, then compares the baseline with one additional clue at a time. Information gain selects each split. Depth is limited to four and each branch needs at least two examples. An unseen value falls back to the majority action at the current node.

Three contiguous validation folds **inside the training portion** rank clues. The last quarter supplies the reported agreement counts. The interactive 3D knot illustrates disagreement. Each particle is decorative. Practice uses earlier cases and can repeat cases between rounds. The later cases measure model agreement, not how well a person can do the job.

| Fictional order workflow | Visible fields only | Best extra clue | With clue |
| --- | --- | --- | --- |
| Address changes | 6 / 12 | Pickup scan | 12 / 12 |
| Replacement orders | 7 / 12 | Stock status | 11 / 12 |
| Delivery delays | 6 / 12 | Last update | 10 / 12 |

These are demonstration results on deliberately constructed data. A mismatch may signal inconsistent decisions, missing context or model limitations. A high match rate does not establish causality or real-world accuracy. Repeated manual selection using holdout scores can bias an estimate. Verify suggestions with the expert on fresh cases before changing a workflow. Do not use this tool to rate employees.

## Handover automation

In **Playbook**, choose **Draft handover**. A local supervised decision tree picks a candidate clue from earlier cases, compares the baseline to that clue on the later quarter, and drafts a brief. It suggests a candidate for human review only with at least 24 earlier cases, 10 later cases and two additional matching decisions on the later set. These are practical guardrails, not statistical proof. The brief includes match counts, how many cases still disagreed, and up to three example rules. It doesn't save rules automatically, contact anyone, or use a hosted model.

## Project structure

- `engine.js` contains the CSV reader, fictional histories, tree learner and validation logic.
- `orbit.js` builds and animates a 3D torus knot with WebGL, adaptive point counts and a Canvas 2D fallback.
- `app.js`, `index.html` and `style.css` implement the simulator, guided demo, practice rounds and exports.
- `icons.js` contains selected Lucide icons with their license notices.
- `engine.test.cjs` checks decision patterns, input handling, limits and isolation of the holdout.

Built by Nayan Nemade.
