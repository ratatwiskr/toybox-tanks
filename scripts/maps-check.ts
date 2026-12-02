import process from 'node:process';

import { createServer } from 'vite';

import type { CampaignMapValidation, GridCell, MapData } from '../src/sim/maps.ts';

interface MapsModule {
  readonly MAPS: readonly MapData[];
  readonly validateCampaign: (maps: readonly MapData[]) => readonly CampaignMapValidation[];
}

function isMapsModule(value: unknown): value is MapsModule {
  return (
    typeof value === 'object' &&
    value !== null &&
    'MAPS' in value &&
    Array.isArray(value.MAPS) &&
    'validateCampaign' in value &&
    typeof value.validateCampaign === 'function'
  );
}

function cellKey(cell: GridCell): string {
  return `${String(cell.x)},${String(cell.y)}`;
}

function renderMap(check: CampaignMapValidation): string[] {
  const unreachable = new Set(check.unreachable.map(cellKey));
  const spawnSight = new Set(check.spawnSight.map(cellKey));

  return check.rows.map((row, y) =>
    Array.from(row, (cell, x) => {
      if (unreachable.has(cellKey({ x, y }))) {
        return 'x';
      }
      if (spawnSight.has(cellKey({ x, y }))) {
        return '!';
      }
      return cell;
    }).join(''),
  );
}

function report(check: CampaignMapValidation, stage: number): string[] {
  const lines = [`Stage ${String(stage)}: ${check.map.name} (${check.ok ? 'OK' : 'INVALID'})`];

  if (check.errors.length === 0) {
    lines.push('  errors: none');
  } else {
    lines.push('  errors:');
    for (const error of check.errors) {
      lines.push(`    - ${error}`);
    }
  }

  if (check.warnings.length === 0) {
    lines.push('  warnings: none');
  } else {
    lines.push('  warnings:');
    for (const warning of check.warnings) {
      lines.push(`    - ${warning}`);
    }
  }

  if (check.ok && !check.initiallyReachable) {
    lines.push('  note: some areas are initially sealed behind cork.');
  }

  lines.push('  x = unreachable after cork clearing, ! = enemy line of sight to a spawn');
  for (const row of renderMap(check)) {
    lines.push(`  ${row}`);
  }

  return lines;
}

async function main(): Promise<void> {
  const server = await createServer({
    appType: 'custom',
    configFile: false,
    logLevel: 'silent',
    server: { middlewareMode: true },
  });

  try {
    const loaded: unknown = await server.ssrLoadModule('/src/sim/maps.ts');
    if (!isMapsModule(loaded)) {
      throw new Error('maps module did not expose MAPS and validateCampaign');
    }

    const checks = loaded.validateCampaign(loaded.MAPS);
    const lines: string[] = [];

    checks.forEach((check, index) => {
      lines.push(...report(check, index + 1));
      lines.push('');
    });

    const invalid = checks.filter((check) => !check.ok).length;
    const warnings = checks.reduce((total, check) => total + check.warnings.length, 0);
    lines.push(
      `${String(checks.length)} rooms checked: ${String(invalid)} invalid, ${String(warnings)} warnings.`,
    );
    process.stdout.write(`${lines.join('\n')}\n`);

    if (invalid > 0) {
      process.exitCode = 1;
    }
  } finally {
    await server.close();
  }
}

await main();
