// Shared helpers for the #447 Network specs (the `NetworkApp` harness).
import type { Harness } from './fixtures';

export type Change = { phase: string; gesture?: string; ops: any[]; origin: string; action: string };
export type Pt = { x: number; y: number };

export const mountApp = (h: Harness, combo: Record<string, unknown> = {}, props: Record<string, unknown> = {}, height = 600) =>
	h.stage.evaluate((el, hh) => { (el as HTMLElement).style.height = `${hh}px`; }, height).then(() => h.mount('NetworkApp', combo, { props, bind: Object.keys(props) }));
export const client = (h: Harness, p: Pt): Promise<Pt> => h.page.evaluate((q) => (window as any).__h.call('toClient', q), p);
export const changes = async (h: Harness): Promise<Change[]> => (await h.events('change')).map((e) => e.args[0] as Change);
export const doc = async (h: Harness) => ({ entities: (await h.val('entities')) as any[], links: (await h.val('links')) as any[] });
export const ent = async (h: Harness, id: string) => (await doc(h)).entities.find((e) => e.id === id);
