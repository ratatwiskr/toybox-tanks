import process from 'node:process';

import { createServer } from 'vite';

import type {
  CampaignMapValidation,
  GridCell,
  HordeMapValidation,
  HordeMapData,
  MapData,
} from '../src/sim/maps.ts';

interface MapsModule {
  readonly MAPS: readonly MapData[];
  readonly HORDES: readonly HordeMapData[];
  readonly validateCampaign: (maps: readonly MapData[]) => readonly CampaignMapValidation[];
  readonly validateHordes: (maps: readonly HordeMapData[]) => readonly HordeMapValidation[];
}

function isMapsModule(value: unknown): value is MapsModule {
  return (
    typeof value === 'object' &&
    value !== null &&
    'MAPS' in value &&
    Array.isArray(value.MAPS) &&
    'HORDES' in value &&
    Array.isArray(value.HORDES) &&
    'validateCampaign' in value &&
    typeof value.validateCampaign === 'function' &&
    'validateHordes' in value &&
    typeof value.validateHordes === 'function'
  );
}

function cellKey(cell: GridCell): string {
  return `${String(cell.x)},${String(cell.y)}`;
}

function renderMap(check: MapValidationLike): string[] {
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

type MapValidationLike = CampaignMapValidation | HordeMapValidation;

function report(check: MapValidationLike, label: string): string[] {
  const lines = [`${label}: ${check.map.name} (${check.ok ? 'OK' : 'INVALID'})`];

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
      throw new Error(
        'maps module did not expose MAPS, HORDES, validateCampaign, and validateHordes',
      );
    }

    const checks = loaded.validateCampaign(loaded.MAPS);
    const hordeChecks = loaded.validateHordes(loaded.HORDES);
    const lines: string[] = [];

    checks.forEach((check, index) => {
      lines.push(...report(check, `Stage ${String(index + 1)}`));
      lines.push('');
    });
    hordeChecks.forEach((check, index) => {
      lines.push(...report(check, `Horde arena ${String(index + 1)}`));
      lines.push('');
    });

    const invalid = checks.filter((check) => !check.ok).length;
    const invalidHorde = hordeChecks.filter((check) => !check.ok).length;
    const warnings = checks.reduce((total, check) => total + check.warnings.length, 0);
    const hordeWarnings = hordeChecks.reduce((total, check) => total + check.warnings.length, 0);
    lines.push(
      `${String(checks.length)} rooms checked: ${String(invalid)} invalid, ${String(warnings)} warnings.`,
    );
    lines.push(
      `${String(hordeChecks.length)} horde arenas checked: ${String(invalidHorde)} invalid, ${String(hordeWarnings)} warnings.`,
    );
    process.stdout.write(`${lines.join('\n')}\n`);

    if (invalid > 0 || invalidHorde > 0) {
      process.exitCode = 1;
    }
  } finally {
    await server.close();
  }
}

await main();
