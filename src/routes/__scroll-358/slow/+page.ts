// a load that takes 900 ms: the old page stays on screen meanwhile
export const load = async () => {
	await new Promise((r) => setTimeout(r, 900));
	return {};
};
