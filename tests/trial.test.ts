// The 14-day Pro trial of this plugin (s1119a T1 pilot, held for after 4 Dec). It starts on Start trial, sends no
// request and lives in the plugin data.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from 'obsidian-test-mocks/obsidian';
import { DAY_MS, SponsorsManager, type TrialRecord } from '../src/license/index';
import BasesFilterSwitchesPlugin from '../src/main';
import { SPONSORS, bindPro } from '../src/pro';
import manifest from '../manifest.json';

const store = () => {
	let saved: unknown = null;
	return { load: () => saved, save: (s: unknown) => void (saved = s) };
};
const tokens = () => ({ get: () => null, set: () => undefined, clear: () => undefined });

describe('Pro trial', () => {
	afterEach(() => {
		vi.useRealTimers();
		bindPro(null);
	});

	it('src/pro.ts and product.yaml agree on 14 days', () => {
		const yamlPath = join(__dirname, '..', 'product.yaml');
		if (existsSync(yamlPath)) {
			const yaml = readFileSync(yamlPath, 'utf8');
			expect(/trial_days: (\d+)/.exec(yaml)?.[1]).toBe('14');
		}
		expect(SPONSORS.trialDays).toBe(14);
	});

	it('Pro stays off until Start trial, then is on for 14 days with no request', () => {
		vi.useFakeTimers();
		const t0 = Date.UTC(2026, 11, 5);
		vi.setSystemTime(t0);
		const http = vi.fn(() => Promise.reject(new Error('no request expected')));
		const trial = store();
		const m = new SponsorsManager({ config: { ...SPONSORS, source: 'bases-filter-switches' }, http, tokens: tokens(), store: store(), trial });
		m.init();
		expect(m.isPro()).toBe(false);
		expect(m.startTrial()).toBe(true);
		expect(m.isPro()).toBe(true);
		vi.setSystemTime(t0 + 14 * DAY_MS);
		expect(m.isPro()).toBe(false);
		expect(http).not.toHaveBeenCalled();
		m.dispose();
	});

	it('the plugin keeps the trial in its plugin data and reads it back on the next load', async () => {
		const app = App.createConfigured__({ files: { 'notes/a.md': '# Hello' } });
		const plugin = new BasesFilterSwitchesPlugin(app as never, manifest as never);
		await plugin.onload();
		const pro = (plugin as unknown as { pro: SponsorsManager }).pro;
		expect(pro.isPro()).toBe(false);
		expect(pro.startTrial()).toBe(true);
		await new Promise((r) => setTimeout(r, 10));
		const data = (await plugin.loadData()) as { proTrial?: TrialRecord };
		expect(data.proTrial?.startedAt).toBeGreaterThan(0);
		plugin.onunload();
		pro.dispose();
		plugin.settings = { showAdd: true, quick: {} };
		await plugin.loadSettings();
		expect(plugin.settings.proTrial?.startedAt).toBe(data.proTrial?.startedAt);
	});
});
