import { describe, expect, it } from 'vitest';
import { App } from 'obsidian-test-mocks/obsidian';
import BasesFilterSwitchesPlugin, { SwitchPickerModal } from '../src/main';
import { filterSwitchItems, listSwitchItems, readConfig, readSelection, type GroupDef, type SwitchPickerItem } from '../src/basefile';
import { bindPro } from '../src/pro';
import manifest from '../manifest.json';

const GROUPS: GroupDef[] = [
	{
		name: 'Status',
		switches: [
			{ label: 'Todo', filter: 'status == "todo"' },
			{ label: 'Doing', filter: 'status == "doing"' },
		],
	},
	{
		name: 'Area',
		switches: [{ label: 'Work', filter: 'area == "work"' }],
	},
];

describe('listSwitchItems and filterSwitchItems', () => {
	it('builds an ordered list of switch items with active state from the selection', () => {
		const items = listSwitchItems(GROUPS, { Status: ['Todo'], Area: [] });
		expect(items).toEqual([
			{ group: 'Status', label: 'Todo', filter: 'status == "todo"', active: true },
			{ group: 'Status', label: 'Doing', filter: 'status == "doing"', active: false },
			{ group: 'Area', label: 'Work', filter: 'area == "work"', active: false },
		]);
	});

	it('returns an empty list for empty groups', () => {
		expect(listSwitchItems([], {})).toEqual([]);
	});

	it('filters by label, group, group/label, or filter expression case-insensitively', () => {
		const items = listSwitchItems(GROUPS, { Status: ['Todo'] });
		expect(filterSwitchItems(items, '')).toHaveLength(3);
		expect(filterSwitchItems(items, '   ')).toHaveLength(3);
		expect(filterSwitchItems(items, 'DOING').map((i) => i.label)).toEqual(['Doing']);
		expect(filterSwitchItems(items, 'area').map((i) => i.label)).toEqual(['Work']);
		expect(filterSwitchItems(items, 'status/todo').map((i) => i.label)).toEqual(['Todo']);
		expect(filterSwitchItems(items, 'area == "work"').map((i) => i.label)).toEqual(['Work']);
		expect(filterSwitchItems(items, 'nonexistent')).toEqual([]);
	});
});

describe('SwitchPickerModal', () => {
	it('renders active and inactive switches with filter text and triggers onPick', () => {
		const app = App.createConfigured__({ files: {} });
		const items: SwitchPickerItem[] = [
			{ group: 'Status', label: 'Todo', filter: 'status == "todo"', active: true },
			{ group: 'Status', label: 'Done', filter: 'status == "done"', active: false },
		];
		const picked: SwitchPickerItem[] = [];
		const modal = new SwitchPickerModal(app as never, items, (item) => picked.push(item));

		expect(modal.getSuggestions('todo').map((i) => i.label)).toEqual(['Todo']);

		const activeEl = document.createElement('div');
		modal.renderSuggestion(items[0]!, activeEl);
		expect(activeEl.textContent).toContain('Status / Todo (on)');
		expect(activeEl.textContent).toContain('status == "todo"');

		const inactiveEl = document.createElement('div');
		modal.renderSuggestion(items[1]!, inactiveEl);
		expect(inactiveEl.textContent).toContain('Status / Done');
		expect(inactiveEl.textContent).not.toContain('(on)');

		modal.onChooseSuggestion(items[0]!);
		expect(picked).toEqual([items[0]]);
	});
});

describe('BasesFilterSwitchesPlugin.toggleSwitchPicker', () => {
	it('does not modify a base that has no switches', async () => {
		const base = 'views:\n  - type: table\n    name: All\n';
		const app = App.createConfigured__({ files: { 'Empty.base': base } });
		const plugin = new BasesFilterSwitchesPlugin(app as never, manifest as never);
		const file = app.vault.getFileByPath('Empty.base');
		if (!file) throw new Error('no file');
		await plugin.toggleSwitchPicker(file as never);
		expect(await app.vault.read(file)).toBe(base);
	});

	it('respects free tier visibility while preserving hidden active switches when toggling', async () => {
		const base = `filters:\n  and:\n    - a == 4\nfilterSwitches:\n  groups:\n    - name: S\n      switches:\n        - label: a1\n          filter: a == 1\n        - label: a2\n          filter: a == 2\n        - label: a3\n          filter: a == 3\n        - label: a4\n          filter: a == 4\n`;
		const app = App.createConfigured__({ files: { 'Tasks.base': base } });
		const plugin = new BasesFilterSwitchesPlugin(app as never, manifest as never);
		const file = app.vault.getFileByPath('Tasks.base');
		if (!file) throw new Error('no file');
		let opened: SwitchPickerModal | null = null;
		const origOpen = SwitchPickerModal.prototype.open;
		SwitchPickerModal.prototype.open = function openStub() {
			opened = this;
		};
		try {
			await plugin.toggleSwitchPicker(file as never);
			expect(opened).not.toBeNull();
			const suggestions = opened!.getSuggestions('');
			expect(suggestions.map((i) => i.label)).toEqual(['a1', 'a2', 'a3']);
			opened!.onChooseSuggestion(suggestions[0]!);
			await new Promise((r) => setTimeout(r, 20));
			const updated = await app.vault.read(file);
			expect(readSelection(updated, readConfig(updated).groups).S).toEqual(['a1', 'a4']);
		} finally {
			SwitchPickerModal.prototype.open = origOpen;
		}
	});

	it('shows all groups and switches when Pro is active', async () => {
		const base = `filterSwitches:\n  groups:\n    - name: Status\n      switches:\n        - label: Todo\n          filter: status == "todo"\n    - name: Area\n      switches:\n        - label: Work\n          filter: area == "work"\n`;
		bindPro({ isPro: () => true, onChange: () => () => undefined } as never);
		const origOpen = SwitchPickerModal.prototype.open;
		let opened: SwitchPickerModal | null = null;
		SwitchPickerModal.prototype.open = function openStub() {
			opened = this;
		};
		try {
			const app = App.createConfigured__({ files: { 'Tasks.base': base } });
			const plugin = new BasesFilterSwitchesPlugin(app as never, manifest as never);
			const file = app.vault.getFileByPath('Tasks.base');
			if (!file) throw new Error('no file');
			await plugin.toggleSwitchPicker(file as never);
			expect(opened).not.toBeNull();
			expect(opened!.getSuggestions('').map((i) => `${i.group}/${i.label}`)).toEqual(['Status/Todo', 'Area/Work']);
		} finally {
			SwitchPickerModal.prototype.open = origOpen;
			bindPro(null);
		}
	});
});
