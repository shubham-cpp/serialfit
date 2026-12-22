// Writes the generated dataset and its issues to .tmp/ for inspection. Run: pnpm dump
import { mkdirSync, writeFileSync } from 'node:fs';
import { analyse, generateDataset } from '../src/core/index.ts';

const started = performance.now();
const { dataset, plantedIssues } = generateDataset();
const { issues } = analyse(dataset);
const ms = Math.round(performance.now() - started);

mkdirSync('.tmp', { recursive: true });
writeFileSync('.tmp/dataset.json', `${JSON.stringify(dataset, null, 2)}\n`);
writeFileSync('.tmp/issues.json', `${JSON.stringify({ plantedIssues, issues }, null, 2)}\n`);

console.log(
  `${dataset.models.length} models, ${dataset.positions.length} positions, ${dataset.parts.length} parts, ` +
    `${dataset.fitment.length} fitment rows, ${dataset.supersessions.length} supersessions, ` +
    `${issues.length} issues (${plantedIssues.length} planted), generated and checked in ${ms} ms.`,
);
console.log('Wrote .tmp/dataset.json and .tmp/issues.json');
