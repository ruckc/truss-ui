<script lang="ts" module>
	/** What a logo snippet receives: a unique id prefix (for SVG `id`s, which must not clash when several buttons render) and whether the button is logo-only. */
	export type LogoContext = { id: string; iconOnly: boolean };
	export { googleLogo, microsoftLogo, appleLogo, facebookLogo, githubLogo };
</script>

{#snippet googleLogo(c: LogoContext)}
	<!-- Google's G logo: the paths from the official sign-in asset bundle, unmodified. Decorative; the name is the text or aria-label. -->
	<svg width="20" height="20" viewBox="10 10 20 20" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
		<mask id="mask0_{c.id + ''}" {...{ "mask-type": "alpha" }} maskUnits="userSpaceOnUse" x="10" y="10" width="20" height="20">
		<path d="M29.3987 18.1814H19.9849V22.0445H25.3598C25.1286 23.294 24.4294 24.3596 23.3676 25.0712C22.4746 25.6716 21.3266 26.0211 19.9849 26.0211C17.3864 26.0211 15.1823 24.2666 14.3947 21.9004C14.1952 21.2989 14.0853 20.6599 14.0853 19.9983C14.0853 19.3367 14.1952 18.6966 14.3947 18.0962C15.1823 15.7311 17.3864 13.9755 19.9849 13.9755C21.4524 13.9755 22.767 14.4816 23.8039 15.4713L26.6653 12.6057C24.936 10.9908 22.6786 10 19.9849 10C16.0832 10 12.705 12.2414 11.0618 15.5076C10.383 16.8592 10 18.3834 10 19.9994C10 21.6155 10.383 23.1396 11.0618 24.4913C12.705 27.7597 16.0832 30 19.9849 30C22.6797 30 24.9485 29.1137 26.6018 27.5861C28.4887 25.8452 29.5732 23.2702 29.5732 20.2275C29.5732 19.5182 29.5131 18.835 29.3987 18.1825V18.1814Z" fill="#E94FFF"/>
		</mask>
		<g mask="url(#mask0_{c.id + ''})">
		<g filter="url(#filter0_f_{c.id + ''})">
		<g clip-path="url(#paint0_angular_{c.id + ''}_clip_path)"><g transform="matrix(0.00804129 -0.00805186 0.00804128 0.00805186 19.6819 19.7927)"><foreignObject x="-2105.64" y="-2105.64" width="4211.29" height="4211.29"><div class="conic"></div></foreignObject></g></g><path d="M7.25922 19.7927C7.25922 12.6759 13.0209 6.90668 20.1283 6.90668C27.2357 6.90668 32.9973 12.6759 32.9973 19.7927C32.9973 26.9094 27.2357 32.6786 20.1283 32.6786C13.0209 32.6786 7.25921 26.9094 7.25922 19.7927Z"/>
		</g>
		<g filter="url(#filter1_f_{c.id + ''})">
		<ellipse cx="20.0496" cy="20.2413" rx="5.39634" ry="2.83537" transform="rotate(24.4473 20.0496 20.2413)" fill="#3186FF"/>
		</g>
		<g filter="url(#filter2_f_{c.id + ''})">
		<ellipse cx="33.3538" cy="18.2155" rx="7.43918" ry="3.09357" fill="#3186FF"/>
		</g>
		<g filter="url(#filter3_f_{c.id + ''})">
		<ellipse cx="25.2744" cy="16.2195" rx="7.40854" ry="2.37805" fill="#FF4641"/>
		</g>
		<g filter="url(#filter4_f_{c.id + ''})">
		<ellipse cx="29.5427" cy="12.9268" rx="7.40854" ry="2.37805" fill="#FF5B8B"/>
		</g>
		<g filter="url(#filter5_f_{c.id + ''})">
		<ellipse cx="24.4817" cy="19.878" rx="8.5061" ry="3.10976" fill="#3186FF"/>
		</g>
		<g filter="url(#filter6_f_{c.id + ''})">
		<ellipse cx="25.1842" cy="14.0197" rx="4.53882" ry="2.37805" transform="rotate(-28.6599 25.1842 14.0197)" fill="#FF4641"/>
		</g>
		</g>
		<defs>
		<filter id="filter0_f_{c.id + ''}" x="5.25922" y="4.90668" width="29.7381" height="29.772" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
		<feFlood flood-opacity="0" result="BackgroundImageFix"/>
		<feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape"/>
		<feGaussianBlur stdDeviation="1" result="effect1_foregroundBlur_{c.id + ''}"/>
		</filter>
		<clipPath id="paint0_angular_{c.id + ''}_clip_path"><path d="M7.25922 19.7927C7.25922 12.6759 13.0209 6.90668 20.1283 6.90668C27.2357 6.90668 32.9973 12.6759 32.9973 19.7927C32.9973 26.9094 27.2357 32.6786 20.1283 32.6786C13.0209 32.6786 7.25921 26.9094 7.25922 19.7927Z"/></clipPath><filter id="filter1_f_{c.id + ''}" x="12.9977" y="14.828" width="14.1038" height="10.8265" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
		<feFlood flood-opacity="0" result="BackgroundImageFix"/>
		<feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape"/>
		<feGaussianBlur stdDeviation="1" result="effect1_foregroundBlur_{c.id + ''}"/>
		</filter>
		<filter id="filter2_f_{c.id + ''}" x="23.9146" y="13.1219" width="18.8784" height="10.1871" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
		<feFlood flood-opacity="0" result="BackgroundImageFix"/>
		<feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape"/>
		<feGaussianBlur stdDeviation="1" result="effect1_foregroundBlur_{c.id + ''}"/>
		</filter>
		<filter id="filter3_f_{c.id + ''}" x="15.8659" y="11.8415" width="18.8171" height="8.7561" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
		<feFlood flood-opacity="0" result="BackgroundImageFix"/>
		<feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape"/>
		<feGaussianBlur stdDeviation="1" result="effect1_foregroundBlur_{c.id + ''}"/>
		</filter>
		<filter id="filter4_f_{c.id + ''}" x="20.1341" y="8.54878" width="18.8171" height="8.7561" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
		<feFlood flood-opacity="0" result="BackgroundImageFix"/>
		<feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape"/>
		<feGaussianBlur stdDeviation="1" result="effect1_foregroundBlur_{c.id + ''}"/>
		</filter>
		<filter id="filter5_f_{c.id + ''}" x="13.9756" y="14.7683" width="21.0122" height="10.2195" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
		<feFlood flood-opacity="0" result="BackgroundImageFix"/>
		<feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape"/>
		<feGaussianBlur stdDeviation="1" result="effect1_foregroundBlur_{c.id + ''}"/>
		</filter>
		<filter id="filter6_f_{c.id + ''}" x="19.0404" y="9.00419" width="12.2878" height="10.0309" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
		<feFlood flood-opacity="0" result="BackgroundImageFix"/>
		<feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape"/>
		<feGaussianBlur stdDeviation="1" result="effect1_foregroundBlur_{c.id + ''}"/>
		</filter>
		</defs>
	</svg>
{/snippet}

{#snippet microsoftLogo()}
	<!-- Microsoft's four-square logo: the rects of the official ms-symbollockup_mssymbol asset (learn.microsoft.com), unmodified. -->
	<svg width="21" height="21" viewBox="0 0 21 21" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
		<rect x="1" y="1" width="9" height="9" fill="#f25022" />
		<rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
		<rect x="11" y="1" width="9" height="9" fill="#7fba00" />
		<rect x="11" y="11" width="9" height="9" fill="#ffb900" />
	</svg>
{/snippet}

{#snippet appleLogo(c: LogoContext)}
	<!-- Apple logo: the path of Apple's "Left Logo Small" (with text) and "Logo Square" (logo only) Sign in with Apple artwork, unmodified; black or white follows the button. -->
	{#if c.iconOnly}
		<svg width="44" height="44" viewBox="6 6 44 44" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
			<path d="M28.2226562,20.3846154 C29.0546875,20.3846154 30.0976562,19.8048315 30.71875,19.0317864 C31.28125,18.3312142 31.6914062,17.352829 31.6914062,16.3744437 C31.6914062,16.2415766 31.6796875,16.1087095 31.65625,16 C30.7304687,16.0362365 29.6171875,16.640178 28.9492187,17.4494596 C28.421875,18.06548 27.9414062,19.0317864 27.9414062,20.0222505 C27.9414062,20.1671964 27.9648438,20.3121424 27.9765625,20.3604577 C28.0351562,20.3725366 28.1289062,20.3846154 28.2226562,20.3846154 Z M25.2929688,35 C26.4296875,35 26.9335938,34.214876 28.3515625,34.214876 C29.7929688,34.214876 30.109375,34.9758423 31.375,34.9758423 C32.6171875,34.9758423 33.4492188,33.792117 34.234375,32.6325493 C35.1132812,31.3038779 35.4765625,29.9993643 35.5,29.9389701 C35.4179688,29.9148125 33.0390625,28.9122695 33.0390625,26.0979021 C33.0390625,23.6579784 34.9140625,22.5588048 35.0195312,22.474253 C33.7773438,20.6382708 31.890625,20.5899555 31.375,20.5899555 C29.9804688,20.5899555 28.84375,21.4596313 28.1289062,21.4596313 C27.3554688,21.4596313 26.3359375,20.6382708 25.1289062,20.6382708 C22.8320312,20.6382708 20.5,22.5950413 20.5,26.2911634 C20.5,28.5861411 21.3671875,31.013986 22.4335938,32.5842339 C23.3476562,33.9129053 24.1445312,35 25.2929688,35 Z" fill="var(--pb-logo)" fill-rule="nonzero" />
		</svg>
	{:else}
		<svg width="24" height="44" viewBox="0 0 24 44" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
			<path d="M12.2337427,16.9879688 C12.8896607,16.9879688 13.7118677,16.5445313 14.2014966,15.9532812 C14.6449341,15.4174609 14.968274,14.6691602 14.968274,13.9208594 C14.968274,13.8192383 14.9590357,13.7176172 14.9405591,13.6344727 C14.2107349,13.6621875 13.3330982,14.1241016 12.8065162,14.7430664 C12.3907935,15.2142188 12.012024,15.9532812 12.012024,16.7108203 C12.012024,16.8216797 12.0305005,16.9325391 12.0397388,16.9694922 C12.0859302,16.9787305 12.1598365,16.9879688 12.2337427,16.9879688 Z M9.92417241,28.1662891 C10.8202857,28.1662891 11.2175318,27.5658008 12.3353638,27.5658008 C13.4716724,27.5658008 13.721106,28.1478125 14.7188404,28.1478125 C15.6980982,28.1478125 16.3540162,27.2424609 16.972981,26.3555859 C17.6658521,25.339375 17.9522388,24.3416406 17.9707154,24.2954492 C17.9060474,24.2769727 16.0306763,23.5101953 16.0306763,21.3576758 C16.0306763,19.491543 17.5088013,18.6508594 17.5919459,18.5861914 C16.612688,17.1819727 15.1253248,17.1450195 14.7188404,17.1450195 C13.6194849,17.1450195 12.7233716,17.8101758 12.1598365,17.8101758 C11.5501099,17.8101758 10.7463794,17.1819727 9.79483648,17.1819727 C7.98413335,17.1819727 6.14571538,18.6785742 6.14571538,21.5054883 C6.14571538,23.2607617 6.8293482,25.1176563 7.67003179,26.3186328 C8.39061773,27.3348438 9.01882085,28.1662891 9.92417241,28.1662891 Z" fill="var(--pb-logo)" fill-rule="nonzero" />
		</svg>
	{/if}
{/snippet}

{#snippet facebookLogo()}
	<!-- Facebook "f" logo: the path of the Facebook Brand Asset Pack's secondary logo (white disc, transparent "f"), unmodified; only the viewBox crops the artboard to the disc. -->
	<svg width="20" height="20" viewBox="100 100 500 500" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
		<path fill-rule="nonzero" fill="#FFFFFF" d="M 600 350 C 600 211.929688 488.070312 100 350 100 C 211.929688 100 100 211.929688 100 350 C 100 467.246094 180.714844 565.621094 289.605469 592.636719 L 289.605469 426.394531 L 238.054688 426.394531 L 238.054688 350 L 289.605469 350 L 289.605469 317.082031 C 289.605469 231.988281 328.113281 192.550781 411.652344 192.550781 C 427.492188 192.550781 454.820312 195.652344 466 198.761719 L 466 268.015625 C 460.101562 267.394531 449.851562 267.082031 437.117188 267.082031 C 396.125 267.082031 380.285156 282.609375 380.285156 322.980469 L 380.285156 350 L 461.945312 350 L 447.917969 426.394531 L 380.285156 426.394531 L 380.285156 598.167969 C 504.074219 583.21875 600 477.816406 600 350" />
	</svg>
{/snippet}

{#snippet githubLogo()}
	<!-- GitHub Invertocat mark: the path of GitHub_Invertocat_White.svg from the official GitHub Logos pack (brand.github.com), unmodified; black or white follows the button. -->
	<svg width="20" height="20" viewBox="0 0 98 96" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
		<path d="M41.4395 69.3848C28.8066 67.8535 19.9062 58.7617 19.9062 46.9902C19.9062 42.2051 21.6289 37.0371 24.5 33.5918C23.2559 30.4336 23.4473 23.7344 24.8828 20.959C28.7109 20.4805 33.8789 22.4902 36.9414 25.2656C40.5781 24.1172 44.4062 23.543 49.0957 23.543C53.7852 23.543 57.6133 24.1172 61.0586 25.1699C64.0254 22.4902 69.2891 20.4805 73.1172 20.959C74.457 23.543 74.6484 30.2422 73.4043 33.4961C76.4668 37.1328 78.0937 42.0137 78.0937 46.9902C78.0937 58.7617 69.1934 67.6621 56.3691 69.2891C59.623 71.3945 61.8242 75.9883 61.8242 81.252L61.8242 91.2051C61.8242 94.0762 64.2168 95.7031 67.0879 94.5547C84.4102 87.9512 98 70.6289 98 49.1914C98 22.1074 75.9883 6.69539e-07 48.9043 4.309e-07C21.8203 1.92261e-07 -1.9479e-07 22.1074 -4.3343e-07 49.1914C-6.20631e-07 70.4375 13.4941 88.0469 31.6777 94.6504C34.2617 95.6074 36.75 93.8848 36.75 91.3008L36.75 83.6445C35.4102 84.2188 33.6875 84.6016 32.1562 84.6016C25.8398 84.6016 22.1074 81.1563 19.4277 74.7441C18.375 72.1602 17.2266 70.6289 15.0254 70.3418C13.877 70.2461 13.4941 69.7676 13.4941 69.1934C13.4941 68.0449 15.4082 67.1836 17.3223 67.1836C20.0977 67.1836 22.4902 68.9063 24.9785 72.4473C26.8926 75.2227 28.9023 76.4668 31.2949 76.4668C33.6875 76.4668 35.2187 75.6055 37.4199 73.4043C39.0469 71.7773 40.291 70.3418 41.4395 69.3848Z" fill="var(--pb-logo)" />
	</svg>
{/snippet}


<style>
	.conic { background: conic-gradient(from 90deg, rgba(255, 70, 65, 1) 0deg, rgba(255, 70, 65, 1) 4.14555deg, rgba(49, 134, 255, 1) 39.154deg, rgba(49, 134, 255, 1) 72.0044deg, rgba(0, 165, 183, 1) 96.7463deg, rgba(14, 188, 95, 1) 120.897deg, rgba(14, 188, 95, 1) 154.722deg, rgba(108, 196, 0, 1) 179.136deg, rgba(255, 204, 0, 1) 203.588deg, rgba(255, 211, 20, 1) 226.915deg, rgba(255, 204, 0, 1) 251.688deg, rgba(255, 106, 43, 1) 273.129deg, rgba(253, 70, 65, 1) 289.305deg, rgba(255, 70, 65, 1) 359.593deg, rgba(255, 70, 65, 1) 360deg); height: 100%; width: 100%; opacity: 1; }
</style>
