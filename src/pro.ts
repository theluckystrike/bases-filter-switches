// Pro through GitHub Sponsors (packages/license, github.ts). product.yaml pro: holds the same values; fx check compares them.
// This file is the one Pro facade: every Pro check in the plugin calls isPro() or onProChange().
import type { SponsorsConfig, SponsorsManager } from './license/index';
import { proNoticeKind, showProNoticeWithWhatPro } from './license/github-obsidian';

export const PRO_PLUGIN_ID = 'bases-filter-switches';

/** Measured upgrade link routed through notemods.com/pro/go with plugin id and surface tag. */
export function proGoUrl(surface: string): string {
	const s = surface.toLowerCase().replace(/[^a-z0-9_-]/g, '-').slice(0, 32) || 'plugin';
	return `https://notemods.com/pro/go?p=${PRO_PLUGIN_ID}&s=${s}`;
}

export const SPONSORS: SponsorsConfig = {
	// Public client id of the seller's OAuth App (device flow on, no client secret anywhere).
	clientId: 'Ov23lic5UPGPZqhBlBGg',
	sponsorLogin: 'theluckystrike',
	minMonthlyUsd: 5,
	oneTimeUsd: 15,
	// 0 = a one-time sponsorship turns Pro on for life.
	oneTimeMonths: 0,
	// Read-only profile access: the sponsorship tier fields need it. No repository or write access.
	scope: 'read:user',
	// Pro for 14 days after the user selects Start trial, with no account and no request (sponsors.ts). Plugin data keeps it.
	trialDays: 14,
};

export const PRO_UI = {
	proSummary: 'Pro adds unlimited switches and groups, presets with a command for each, default switches, switches built from the values of a property, and up to 5 quick property filters at the same time.',
	priceText: 'Sponsor $5 a month, or $15 once. When you have paid $15 in total, Pro stays on.',
};

let manager: SponsorsManager | null = null;
/** Opens the "What Pro adds" window. main.ts sets it in onload. */
let whatPro: (() => void) | null = null;

/** Connects the facade to the plugin's GitHub Sponsors state (main.ts onload). */
export function bindPro(m: SponsorsManager | null): void {
	manager = m;
}

/** Pro from the cached GitHub Sponsors answer. Never sends a request. */
export function isPro(): boolean {
	return manager?.isPro() ?? false;
}

/** Calls cb after every change of the Pro state. Returns the function that removes cb. */
export function onProChange(cb: () => void): () => void {
	return manager ? manager.onChange(cb) : () => undefined;
}

/** Sets the function that opens the "What Pro adds" window (the link in the Pro notice). */
export function bindWhatPro(open: (() => void) | null): void {
	whatPro = open;
}

/** True when the user is on the free tier and not waiting on a sponsorship recheck. */
export function canPitchPro(): boolean {
	if (isPro()) return false;
	return !manager || proNoticeKind(manager) === 'pitch';
}

/**
 * Shows the shared Pro notice: the lead, then the next step for this user. A free user gets a Sponsor on GitHub button.
 * The notice also has a "What Pro adds" link and a contextual upgrade link routed via /pro/go.
 */
export function proNotice(lead: string, surface = 'notice'): void {
	const notice = showProNoticeWithWhatPro(manager, lead, () => whatPro?.());
	const host = (notice as Partial<{ messageEl: HTMLElement }> | null)?.messageEl;
	if (!host || !canPitchPro()) return;
	const row = host.createDiv({ cls: 'fsw-pro-notice-go' });
	row.createEl('a', {
		cls: 'fsw-pro-go',
		text: 'See Pro options',
		attr: { href: proGoUrl(surface), target: '_blank', rel: 'noopener' },
	});
}
