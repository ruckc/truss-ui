// Expected behaviour of src/lib/edtf.ts (#408), as data: tests-ssr/edtf.test.mjs runs it in Node and tests/historical-date-input-408.spec.ts
// runs it again in the browser (the browser run is what the per-file coverage floor counts). Descriptions are in en-US unless a case says.

/** `parseHistoricalDate(text, { locale: 'en-US', ...options })` succeeds with this EDTF, range and description. */
export type ParseCase = { text: string; edtf: string; earliest: string | null; latest: string | null; description: string; options?: { numericOrder?: 'dmy' | 'mdy'; locale?: string; approximate?: { years?: number; months?: number; days?: number }; minYear?: number; clampMinYear?: boolean } };

export const PARSED: ParseCase[] = [
	// ───── exact dates
	{ text: '1850-03-12', edtf: '1850-03-12', earliest: '1850-03-12', latest: '1850-03-12', description: 'March 12, 1850' },
	{ text: '1850-3-5', edtf: '1850-03-05', earliest: '1850-03-05', latest: '1850-03-05', description: 'March 5, 1850' },
	{ text: '12 March 1850', edtf: '1850-03-12', earliest: '1850-03-12', latest: '1850-03-12', description: 'March 12, 1850' },
	{ text: '12th of Mar. 1850', edtf: '1850-03-12', earliest: '1850-03-12', latest: '1850-03-12', description: 'March 12, 1850' },
	{ text: 'March 12, 1850', edtf: '1850-03-12', earliest: '1850-03-12', latest: '1850-03-12', description: 'March 12, 1850' },
	{ text: 'Sept 1st 1850', edtf: '1850-09-01', earliest: '1850-09-01', latest: '1850-09-01', description: 'September 1, 1850' },
	{ text: 'March the 3rd 1850', edtf: '1850-03-03', earliest: '1850-03-03', latest: '1850-03-03', description: 'March 3, 1850' },
	{ text: 'March 1850', edtf: '1850-03', earliest: '1850-03-01', latest: '1850-03-31', description: 'March 1850' },
	{ text: 'Feb of 1852', edtf: '1852-02', earliest: '1852-02-01', latest: '1852-02-29', description: 'February 1852' },
	{ text: '1850-3', edtf: '1850-03', earliest: '1850-03-01', latest: '1850-03-31', description: 'March 1850' },
	{ text: '1850', edtf: '1850', earliest: '1850-01-01', latest: '1850-12-31', description: '1850' },
	{ text: '  1850.  ', edtf: '1850', earliest: '1850-01-01', latest: '1850-12-31', description: '1850' },
	{ text: '850', edtf: '0850', earliest: '0850-01-01', latest: '0850-12-31', description: '850' },
	{ text: 'AD 850', edtf: '0850', earliest: '0850-01-01', latest: '0850-12-31', description: '850' },
	{ text: '1066 CE', edtf: '1066', earliest: '1066-01-01', latest: '1066-12-31', description: '1066' },
	// leap days
	{ text: '29 February 2000', edtf: '2000-02-29', earliest: '2000-02-29', latest: '2000-02-29', description: 'February 29, 2000' },
	{ text: '29 Feb 1852', edtf: '1852-02-29', earliest: '1852-02-29', latest: '1852-02-29', description: 'February 29, 1852' },
	{ text: '1600-02-29', edtf: '1600-02-29', earliest: '1600-02-29', latest: '1600-02-29', description: 'February 29, 1600' },
	// numeric dates: the day over 12 decides, or numericOrder
	{ text: '13/4/1850', edtf: '1850-04-13', earliest: '1850-04-13', latest: '1850-04-13', description: 'April 13, 1850' },
	{ text: '4/13/1850', edtf: '1850-04-13', earliest: '1850-04-13', latest: '1850-04-13', description: 'April 13, 1850' },
	{ text: '5.5.1850', edtf: '1850-05-05', earliest: '1850-05-05', latest: '1850-05-05', description: 'May 5, 1850' },
	{ text: '3/4/1850', edtf: '1850-04-03', earliest: '1850-04-03', latest: '1850-04-03', description: 'April 3, 1850', options: { numericOrder: 'dmy' } },
	{ text: '4/12/1921', edtf: '1921-04-12', earliest: '1921-04-12', latest: '1921-04-12', description: 'April 12, 1921' },
	{ text: '4/12/1921', edtf: '1921-12-04', earliest: '1921-12-04', latest: '1921-12-04', description: '4 December 1921', options: { locale: 'en-GB' } },
	{ text: '4/12/1921', edtf: '1921-12-04', earliest: '1921-12-04', latest: '1921-12-04', description: 'December 4, 1921', options: { numericOrder: 'dmy' } },
	{ text: 'April 12, 1921', edtf: '1921-04-12', earliest: '1921-04-12', latest: '1921-04-12', description: 'April 12, 1921' },
	{ text: '12 Apr 1921', edtf: '1921-04-12', earliest: '1921-04-12', latest: '1921-04-12', description: 'April 12, 1921' },
	{ text: '3/4/1850', edtf: '1850-03-04', earliest: '1850-03-04', latest: '1850-03-04', description: 'March 4, 1850', options: { numericOrder: 'mdy' } },
	// ───── approximate and uncertain
	{ text: 'c. 1850', edtf: '1850~', earliest: '1845-01-01', latest: '1855-12-31', description: 'about 1850' },
	{ text: 'c 1850', edtf: '1850~', earliest: '1845-01-01', latest: '1855-12-31', description: 'about 1850' },
	{ text: 'c1850', edtf: '1850~', earliest: '1845-01-01', latest: '1855-12-31', description: 'about 1850' },
	{ text: 'circa 1850', edtf: '1850~', earliest: '1845-01-01', latest: '1855-12-31', description: 'about 1850' },
	{ text: 'Circa 1850', edtf: '1850~', earliest: '1845-01-01', latest: '1855-12-31', description: 'about 1850' },
	{ text: 'about 1850', edtf: '1850~', earliest: '1845-01-01', latest: '1855-12-31', description: 'about 1850' },
	{ text: 'ca 1850', edtf: '1850~', earliest: '1845-01-01', latest: '1855-12-31', description: 'about 1850' },
	{ text: 'ca. 1850', edtf: '1850~', earliest: '1845-01-01', latest: '1855-12-31', description: 'about 1850' },
	{ text: 'around 1850', edtf: '1850~', earliest: '1845-01-01', latest: '1855-12-31', description: 'about 1850' },
	{ text: 'approx. 1850', edtf: '1850~', earliest: '1845-01-01', latest: '1855-12-31', description: 'about 1850' },
	{ text: 'abt 1850', edtf: '1850~', earliest: '1845-01-01', latest: '1855-12-31', description: 'about 1850' },
	// #418: "roughly" says near (approximate, ~); "likely" says it may be wrong (uncertain, ?), like "probably"
	{ text: 'roughly 1850', edtf: '1850~', earliest: '1845-01-01', latest: '1855-12-31', description: 'about 1850' },
	{ text: 'Roughly March 1850', edtf: '1850-03~', earliest: '1850-02-01', latest: '1850-04-30', description: 'about March 1850' },
	{ text: 'roughly 1850-55', edtf: '1850~/1855~', earliest: '1845-01-01', latest: '1860-12-31', description: 'about 1850 to about 1855' },
	{ text: 'likely 1850', edtf: '1850?', earliest: '1850-01-01', latest: '1850-12-31', description: '1850?' },
	{ text: 'Likely spring 1921', edtf: '1921-21?', earliest: '1921-03-01', latest: '1921-05-31', description: 'spring 1921?' },
	{ text: 'likely roughly 1850', edtf: '1850%', earliest: '1845-01-01', latest: '1855-12-31', description: 'about 1850?' },
	{ text: '~1850', edtf: '1850~', earliest: '1845-01-01', latest: '1855-12-31', description: 'about 1850' },
	{ text: '1850 ~', edtf: '1850~', earliest: '1845-01-01', latest: '1855-12-31', description: 'about 1850' },
	{ text: 'c. 1850', edtf: '1850~', earliest: '1848-01-01', latest: '1852-12-31', description: 'about 1850', options: { approximate: { years: 2 } } },
	{ text: 'c. 1850', edtf: '1850~', earliest: '1850-01-01', latest: '1850-12-31', description: 'about 1850', options: { approximate: { years: 0, months: 0, days: 0 } } },
	{ text: 'about March 1850', edtf: '1850-03~', earliest: '1850-02-01', latest: '1850-04-30', description: 'about March 1850' },
	{ text: 'about 31 December 1850', edtf: '1850-12-31~', earliest: '1850-12-24', latest: '1851-01-07', description: 'about December 31, 1850' },
	{ text: '1850?', edtf: '1850?', earliest: '1850-01-01', latest: '1850-12-31', description: '1850?' },
	{ text: 'probably 1850', edtf: '1850?', earliest: '1850-01-01', latest: '1850-12-31', description: '1850?' },
	{ text: 'possibly March 1850', edtf: '1850-03?', earliest: '1850-03-01', latest: '1850-03-31', description: 'March 1850?' },
	{ text: 'c. 1850?', edtf: '1850%', earliest: '1845-01-01', latest: '1855-12-31', description: 'about 1850?' },
	{ text: '1850%', edtf: '1850%', earliest: '1845-01-01', latest: '1855-12-31', description: 'about 1850?' },
	// ───── seasons and quarters
	{ text: 'spring 1921', edtf: '1921-21', earliest: '1921-03-01', latest: '1921-05-31', description: 'spring 1921' },
	{ text: 'Summer of 1921', edtf: '1921-22', earliest: '1921-06-01', latest: '1921-08-31', description: 'summer 1921' },
	{ text: 'autumn 1921', edtf: '1921-23', earliest: '1921-09-01', latest: '1921-11-30', description: 'autumn 1921' },
	{ text: 'fall 1921', edtf: '1921-23', earliest: '1921-09-01', latest: '1921-11-30', description: 'autumn 1921' },
	{ text: 'winter 1921', edtf: '1921-24', earliest: '1921-12-01', latest: '1922-02-28', description: 'winter 1921' },
	{ text: 'winter 1999', edtf: '1999-24', earliest: '1999-12-01', latest: '2000-02-29', description: 'winter 1999' },
	{ text: 'c. spring 1921', edtf: '1921-21~', earliest: '1921-02-01', latest: '1921-06-30', description: 'about spring 1921' },
	{ text: 'Q1 1921', edtf: '1921-33', earliest: '1921-01-01', latest: '1921-03-31', description: 'Q1 1921' },
	{ text: '1921 Q4', edtf: '1921-36', earliest: '1921-10-01', latest: '1921-12-31', description: 'Q4 1921' },
	// ───── decades and centuries
	{ text: '1850s', edtf: '185X', earliest: '1850-01-01', latest: '1859-12-31', description: '1850s' },
	{ text: "the 1850's", edtf: '185X', earliest: '1850-01-01', latest: '1859-12-31', description: '1850s' },
	{ text: 'the 1800s', edtf: '18XX', earliest: '1800-01-01', latest: '1899-12-31', description: '19th century' },
	{ text: 'the 1900s', edtf: '19XX', earliest: '1900-01-01', latest: '1999-12-31', description: '20th century' },
	// ...but "the 2000s" is the decade people mean by it
	{ text: 'the 2000s', edtf: '200X', earliest: '2000-01-01', latest: '2009-12-31', description: '2000s' },
	{ text: '2000s', edtf: '200X', earliest: '2000-01-01', latest: '2009-12-31', description: '2000s' },
	{ text: '850s', edtf: '085X', earliest: '0850-01-01', latest: '0859-12-31', description: '850s' },
	{ text: 'c. 1850s', edtf: '185X~', earliest: '1845-01-01', latest: '1864-12-31', description: 'about 1850s' },
	{ text: '19th century', edtf: '18XX', earliest: '1800-01-01', latest: '1899-12-31', description: '19th century' },
	{ text: '19th c.', edtf: '18XX', earliest: '1800-01-01', latest: '1899-12-31', description: '19th century' },
	{ text: 'nineteenth century', edtf: '18XX', earliest: '1800-01-01', latest: '1899-12-31', description: '19th century' },
	{ text: '21st century', edtf: '20XX', earliest: '2000-01-01', latest: '2099-12-31', description: '21st century' },
	{ text: '1st century', edtf: '00XX', earliest: '0000-01-01', latest: '0099-12-31', description: '1st century' },
	{ text: '2nd century', edtf: '01XX', earliest: '0100-01-01', latest: '0199-12-31', description: '2nd century' },
	{ text: '3rd century', edtf: '02XX', earliest: '0200-01-01', latest: '0299-12-31', description: '3rd century' },
	{ text: '11th century', edtf: '10XX', earliest: '1000-01-01', latest: '1099-12-31', description: '11th century' },
	// ───── ranges
	{ text: '1850-1855', edtf: '1850/1855', earliest: '1850-01-01', latest: '1855-12-31', description: '1850 to 1855' },
	{ text: '1850 - 1855', edtf: '1850/1855', earliest: '1850-01-01', latest: '1855-12-31', description: '1850 to 1855' },
	{ text: '1850–55', edtf: '1850/1855', earliest: '1850-01-01', latest: '1855-12-31', description: '1850 to 1855' },
	{ text: '1850-55', edtf: '1850/1855', earliest: '1850-01-01', latest: '1855-12-31', description: '1850 to 1855' },
	{ text: '1921-24', edtf: '1921/1924', earliest: '1921-01-01', latest: '1924-12-31', description: '1921 to 1924' },
	{ text: '1910-13', edtf: '1910/1913', earliest: '1910-01-01', latest: '1913-12-31', description: '1910 to 1913' },
	{ text: '1921-04', edtf: '1921-04', earliest: '1921-04-01', latest: '1921-04-30', description: 'April 1921' },
	{ text: '1921—24', edtf: '1921/1924', earliest: '1921-01-01', latest: '1924-12-31', description: '1921 to 1924' },
	{ text: '1850 to 1855', edtf: '1850/1855', earliest: '1850-01-01', latest: '1855-12-31', description: '1850 to 1855' },
	{ text: '1850 until 1855', edtf: '1850/1855', earliest: '1850-01-01', latest: '1855-12-31', description: '1850 to 1855' },
	{ text: 'from 1850 to 1855', edtf: '1850/1855', earliest: '1850-01-01', latest: '1855-12-31', description: '1850 to 1855' },
	{ text: 'between 1850 and 1855', edtf: '1850/1855', earliest: '1850-01-01', latest: '1855-12-31', description: '1850 to 1855' },
	{ text: 'between March 1850 and 4 May 1851', edtf: '1850-03/1851-05-04', earliest: '1850-03-01', latest: '1851-05-04', description: 'March 1850 to May 4, 1851' },
	{ text: 'c. 1850 to spring 1855', edtf: '1850~/1855-21', earliest: '1845-01-01', latest: '1855-05-31', description: 'about 1850 to spring 1855' },
	{ text: '1850s to 1870s', edtf: '185X/187X', earliest: '1850-01-01', latest: '1879-12-31', description: '1850s to 1870s' },
	// the same year at both ends is that year
	{ text: '1850 to 1850', edtf: '1850', earliest: '1850-01-01', latest: '1850-12-31', description: '1850' },
	{ text: '1850-1850', edtf: '1850', earliest: '1850-01-01', latest: '1850-12-31', description: '1850' },
	// "c." before a range with an abbreviated end qualifies both ends (EDTF level 1 qualifies each endpoint); a full end stands alone
	{ text: 'c. 1850-55', edtf: '1850~/1855~', earliest: '1845-01-01', latest: '1860-12-31', description: 'about 1850 to about 1855' },
	{ text: 'c. 1850–55', edtf: '1850~/1855~', earliest: '1845-01-01', latest: '1860-12-31', description: 'about 1850 to about 1855' },
	{ text: '~1850-55', edtf: '1850~/1855~', earliest: '1845-01-01', latest: '1860-12-31', description: 'about 1850 to about 1855' },
	{ text: 'c. 1850-1855', edtf: '1850~/1855', earliest: '1845-01-01', latest: '1855-12-31', description: 'about 1850 to 1855' },
	{ text: 'c. 1921-24', edtf: '1921~/1924~', earliest: '1916-01-01', latest: '1929-12-31', description: 'about 1921 to about 1924' },
	// open ranges
	{ text: 'before 1900', edtf: '../1899', earliest: null, latest: '1899-12-31', description: 'before 1900' },
	{ text: 'by 1900', edtf: '../1900', earliest: null, latest: '1900-12-31', description: 'until 1900' },
	{ text: 'until 1900', edtf: '../1900', earliest: null, latest: '1900-12-31', description: 'until 1900' },
	{ text: '1900 or earlier', edtf: '../1900', earliest: null, latest: '1900-12-31', description: 'until 1900' },
	{ text: 'by March 1900', edtf: '../1900-03', earliest: null, latest: '1900-03-31', description: 'until March 1900' },
	{ text: 'after 1900', edtf: '1901/..', earliest: '1901-01-01', latest: null, description: 'after 1900' },
	{ text: 'since 1900', edtf: '1900/..', earliest: '1900-01-01', latest: null, description: 'from 1900' },
	{ text: 'from 1900', edtf: '1900/..', earliest: '1900-01-01', latest: null, description: 'from 1900' },
	{ text: '1900 or later', edtf: '1900/..', earliest: '1900-01-01', latest: null, description: 'from 1900' },
	// #418: "prior to" is "before"; "onwards" / "onward" include the date, like "since", "from" and "or later"
	{ text: 'prior to 1900', edtf: '../1899', earliest: null, latest: '1899-12-31', description: 'before 1900' },
	{ text: 'Prior to March 1900', edtf: '../1900-02', earliest: null, latest: '1900-02-28', description: 'before March 1900' },
	{ text: '1900 onwards', edtf: '1900/..', earliest: '1900-01-01', latest: null, description: 'from 1900' },
	{ text: '1900 onward', edtf: '1900/..', earliest: '1900-01-01', latest: null, description: 'from 1900' },
	{ text: 'from 1900 onwards', edtf: '1900/..', earliest: '1900-01-01', latest: null, description: 'from 1900' },
	{ text: 'since spring 1921 onward', edtf: '1921-21/..', earliest: '1921-03-01', latest: null, description: 'from spring 1921' },
	{ text: 'c. 1900 onwards', edtf: '1900~/..', earliest: '1895-01-01', latest: null, description: 'from about 1900' },
	// "before" and "after" step the unit of the date
	{ text: 'before 1857', edtf: '../1856', earliest: null, latest: '1856-12-31', description: 'before 1857' },
	{ text: 'after 1910', edtf: '1911/..', earliest: '1911-01-01', latest: null, description: 'after 1910' },
	{ text: 'after 1905', edtf: '1906/..', earliest: '1906-01-01', latest: null, description: 'after 1905' },
	{ text: 'since 1911', edtf: '1911/..', earliest: '1911-01-01', latest: null, description: 'from 1911' },
	{ text: 'before 1900?', edtf: '../1899?', earliest: null, latest: '1899-12-31', description: 'before 1900?' },
	{ text: 'after c. 1900', edtf: '1901~/..', earliest: '1896-01-01', latest: null, description: 'after about 1900' },
	{ text: 'before March 1900', edtf: '../1900-02', earliest: null, latest: '1900-02-28', description: 'before March 1900' },
	{ text: 'after December 1899', edtf: '1900-01/..', earliest: '1900-01-01', latest: null, description: 'after December 1899' },
	{ text: 'before 1 January 1900', edtf: '../1899-12-31', earliest: null, latest: '1899-12-31', description: 'before January 1, 1900' },
	{ text: 'before spring 1921', edtf: '../1920-24', earliest: null, latest: '1921-02-28', description: 'before spring 1921' },
	{ text: 'after winter 1921', edtf: '1922-21/..', earliest: '1922-03-01', latest: null, description: 'after winter 1921' },
	{ text: 'before Q1 1921', edtf: '../1920-36', earliest: null, latest: '1920-12-31', description: 'before Q1 1921' },
	{ text: 'before the 1850s', edtf: '../184X', earliest: null, latest: '1849-12-31', description: 'before 1850s' },
	{ text: 'after the 19th century', edtf: '19XX/..', earliest: '1900-01-01', latest: null, description: 'after 19th century' },
	{ text: 'before c. 1900', edtf: '../1899~', earliest: null, latest: '1904-12-31', description: 'before about 1900' },
	{ text: 'since 9999', edtf: '9999/..', earliest: '9999-01-01', latest: null, description: 'from 9999' },
	// ───── EDTF as is
	{ text: '1850~', edtf: '1850~', earliest: '1845-01-01', latest: '1855-12-31', description: 'about 1850' },
	{ text: '185X', edtf: '185X', earliest: '1850-01-01', latest: '1859-12-31', description: '1850s' },
	{ text: '185x', edtf: '185X', earliest: '1850-01-01', latest: '1859-12-31', description: '1850s' },
	{ text: '18XX', edtf: '18XX', earliest: '1800-01-01', latest: '1899-12-31', description: '19th century' },
	{ text: '1985-XX', edtf: '1985-XX', earliest: '1985-01-01', latest: '1985-12-31', description: '1985' },
	{ text: '1985-04-XX', edtf: '1985-04-XX', earliest: '1985-04-01', latest: '1985-04-30', description: 'April 1985' },
	{ text: '1985-XX-XX', edtf: '1985-XX-XX', earliest: '1985-01-01', latest: '1985-12-31', description: '1985' },
	{ text: '1985-02-XX', edtf: '1985-02-XX', earliest: '1985-02-01', latest: '1985-02-28', description: 'February 1985' },
	{ text: '1985-XX-31', edtf: '1985-XX-31', earliest: '1985-01-31', latest: '1985-12-31', description: 'sometime in Jan 31 – Dec 31, 1985' },
	{ text: '198X-04', edtf: '198X-04', earliest: '1980-04-01', latest: '1989-04-30', description: 'sometime in April 1980 – April 1989' },
	{ text: '1XXX', edtf: '1XXX', earliest: '1000-01-01', latest: '1999-12-31', description: 'sometime in 1000–1999' },
	{ text: '19X0', edtf: '19X0', earliest: '1900-01-01', latest: '1990-12-31', description: 'sometime in 1900–1990' },
	{ text: '1985-1X', edtf: '1985-1X', earliest: '1985-10-01', latest: '1985-12-31', description: 'sometime in October – December 1985' },
	{ text: '18XX-02-29', edtf: '18XX-02-29', earliest: '1804-02-29', latest: '1896-02-29', description: 'sometime in Feb 29, 1804 – Feb 29, 1896' },
	{ text: '185X-21', edtf: '185X-21', earliest: '1850-03-01', latest: '1859-05-31', description: 'sometime in March 1850 – May 1859' },
	{ text: '1850/1855', edtf: '1850/1855', earliest: '1850-01-01', latest: '1855-12-31', description: '1850 to 1855' },
	{ text: '1850~/1855?', edtf: '1850~/1855?', earliest: '1845-01-01', latest: '1855-12-31', description: 'about 1850 to 1855?' },
	{ text: '../1900', edtf: '../1900', earliest: null, latest: '1900-12-31', description: 'until 1900' },
	{ text: '../1899', edtf: '../1899', earliest: null, latest: '1899-12-31', description: 'before 1900' },
	{ text: '1900/..', edtf: '1900/..', earliest: '1900-01-01', latest: null, description: 'from 1900' },
	{ text: '1901/..', edtf: '1901/..', earliest: '1901-01-01', latest: null, description: 'after 1900' },
	{ text: '/1900', edtf: '/1900', earliest: null, latest: '1900-12-31', description: 'unknown to 1900' },
	{ text: '1900/', edtf: '1900/', earliest: '1900-01-01', latest: null, description: '1900 to unknown' },
	{ text: '0000', edtf: '0000', earliest: '0000-01-01', latest: '0000-12-31', description: '0' },
	{ text: '0001~', edtf: '0001~', earliest: '0000-01-01', latest: '0006-12-31', description: 'about 1' },
	{ text: '9999~', edtf: '9999~', earliest: '9994-01-01', latest: '9999-12-31', description: 'about 9999' },
	// #418 minYear: what starts in or after that year passes; an open start passes when its end does
	{ text: '0001', edtf: '0001', earliest: '0001-01-01', latest: '0001-12-31', description: '1', options: { minYear: 1 } },
	{ text: 'before 1900', edtf: '../1899', earliest: null, latest: '1899-12-31', description: 'before 1900', options: { minYear: 1 } },
	{ text: '/1900', edtf: '/1900', earliest: null, latest: '1900-12-31', description: 'unknown to 1900', options: { minYear: 1900 } },
	{ text: 'c. 1850', edtf: '1850~', earliest: '1850-01-01', latest: '1850-12-31', description: 'about 1850', options: { minYear: 1850, approximate: { years: 0 } } },
	{ text: '1900 onwards', edtf: '1900/..', earliest: '1900-01-01', latest: null, description: 'from 1900', options: { minYear: 1900 } },
	// #423 clampMinYear: a value that straddles minYear is kept, its range starting on 1 January of minYear (the EDTF is not changed)
	{ text: '1st century', edtf: '00XX', earliest: '0001-01-01', latest: '0099-12-31', description: '1st century', options: { minYear: 1, clampMinYear: true } },
	{ text: '00XX', edtf: '00XX', earliest: '0001-01-01', latest: '0099-12-31', description: '1st century', options: { minYear: 1, clampMinYear: true } },
	{ text: '000X', edtf: '000X', earliest: '0001-01-01', latest: '0009-12-31', description: '0s', options: { minYear: 1, clampMinYear: true } },
	{ text: '1850 to 1950', edtf: '1850/1950', earliest: '1900-01-01', latest: '1950-12-31', description: '1850 to 1950', options: { minYear: 1900, clampMinYear: true } },
	{ text: '0000/..', edtf: '0000/..', earliest: '0001-01-01', latest: null, description: 'from 0', options: { minYear: 1, clampMinYear: true } },
	{ text: '0000/', edtf: '0000/', earliest: '0001-01-01', latest: null, description: '0 to unknown', options: { minYear: 1, clampMinYear: true } },
	// ...and the earliest day of any range, widened for approximation too, is not before it
	{ text: '0001~', edtf: '0001~', earliest: '0001-01-01', latest: '0006-12-31', description: 'about 1', options: { minYear: 1, clampMinYear: true } },
	{ text: 'c. 1852', edtf: '1852~', earliest: '1850-01-01', latest: '1857-12-31', description: 'about 1852', options: { minYear: 1850, clampMinYear: true } },
	// what does not reach back before minYear, or has an open start, is as without clampMinYear
	{ text: '1950', edtf: '1950', earliest: '1950-01-01', latest: '1950-12-31', description: '1950', options: { minYear: 1900, clampMinYear: true } },
	{ text: 'before 1900', edtf: '../1899', earliest: null, latest: '1899-12-31', description: 'before 1900', options: { minYear: 1, clampMinYear: true } },
	// clampMinYear without minYear does nothing
	{ text: '0000', edtf: '0000', earliest: '0000-01-01', latest: '0000-12-31', description: '0', options: { clampMinYear: true } },
	// ───── month names of the locale, besides English
	{ text: '12 mars 1850', edtf: '1850-03-12', earliest: '1850-03-12', latest: '1850-03-12', description: '12 mars 1850', options: { locale: 'fr-FR' } },
	{ text: 'févr. 1850', edtf: '1850-02', earliest: '1850-02-01', latest: '1850-02-28', description: 'février 1850', options: { locale: 'fr-FR' } }
];

/** `parseHistoricalDate(text, options)` fails with this code, naming this part (as written). */
export type ParseErrorCase = { text: string; code: 'empty' | 'unrecognized' | 'invalid-date' | 'ambiguous' | 'reversed' | 'too-early'; part: string; message: string; options?: { numericOrder?: 'dmy' | 'mdy'; locale?: string; minYear?: number; clampMinYear?: boolean; approximate?: { years?: number; months?: number; days?: number } } };

export const PARSE_ERRORS: ParseErrorCase[] = [
	{ text: '', code: 'empty', part: '', message: 'Enter a date.' },
	{ text: '   ', code: 'empty', part: '', message: 'Enter a date.' },
	{ text: 'Foo', code: 'unrecognized', part: 'Foo', message: '"Foo" is not a date this field understands.' },
	{ text: '18', code: 'unrecognized', part: '18', message: '"18" is not a date this field understands.' },
	{ text: 'early 1850s', code: 'unrecognized', part: 'early 1850s', message: '"early 1850s" is not a date this field understands.' },
	{ text: 'between 1850 and Foo', code: 'unrecognized', part: 'Foo', message: '"Foo" is not a date this field understands.' },
	{ text: 'Foo to 1855', code: 'unrecognized', part: 'Foo', message: '"Foo" is not a date this field understands.' },
	{ text: 'before Foo', code: 'unrecognized', part: 'Foo', message: '"Foo" is not a date this field understands.' },
	{ text: 'after Foo', code: 'unrecognized', part: 'Foo', message: '"Foo" is not a date this field understands.' },
	{ text: 'by Foo', code: 'unrecognized', part: 'Foo', message: '"Foo" is not a date this field understands.' },
	{ text: 'since Foo', code: 'unrecognized', part: 'Foo', message: '"Foo" is not a date this field understands.' },
	{ text: 'Foo or earlier', code: 'unrecognized', part: 'Foo', message: '"Foo" is not a date this field understands.' },
	{ text: 'Foo or later', code: 'unrecognized', part: 'Foo', message: '"Foo" is not a date this field understands.' },
	{ text: '1850/03/12', code: 'unrecognized', part: '1850/03/12', message: '"1850/03/12" is not a date this field understands.' },
	{ text: '1850-03-12T10:00', code: 'unrecognized', part: '1850-03-12T10:00', message: '"1850-03-12T10:00" is not a date this field understands.' },
	{ text: 'Smarch 1850', code: 'unrecognized', part: 'Smarch 1850', message: '"Smarch 1850" is not a date this field understands.' },
	{ text: '0th century', code: 'unrecognized', part: '0th century', message: '"0th century" is not a date this field understands.' },
	{ text: 'umpteenth century', code: 'unrecognized', part: 'umpteenth century', message: '"umpteenth century" is not a date this field understands.' },
	{ text: '12 mars 1850', code: 'unrecognized', part: '12 mars 1850', message: '"12 mars 1850" is not a date this field understands.' },
	{ text: '12 mars 1850', code: 'unrecognized', part: '12 mars 1850', message: '"12 mars 1850" is not a date this field understands.', options: { locale: 'xx-invalid-locale-tag-!!' } },
	// dates that do not exist
	{ text: '1850-02-30', code: 'invalid-date', part: '1850-02-30', message: '1850-02-30 is not a real date.' },
	{ text: '29 February 1900', code: 'invalid-date', part: '29 February 1900', message: '29 February 1900 is not a real date.' },
	{ text: '1851-02-29', code: 'invalid-date', part: '1851-02-29', message: '1851-02-29 is not a real date.' },
	{ text: '31 April 1850', code: 'invalid-date', part: '31 April 1850', message: '31 April 1850 is not a real date.' },
	{ text: '1850-13', code: 'invalid-date', part: '1850-13', message: '1850-13 is not a real date.' },
	{ text: '1850-42', code: 'invalid-date', part: '1850-42', message: '1850-42 is not a real date.' },
	{ text: '1850-21-03', code: 'invalid-date', part: '1850-21-03', message: '1850-21-03 is not a real date.' },
	{ text: '1850-2X', code: 'invalid-date', part: '1850-2X', message: '1850-2X is not a real date.' },
	{ text: '1985-02-3X', code: 'invalid-date', part: '1985-02-3X', message: '1985-02-3X is not a real date.' },
	{ text: '1850-00-01', code: 'invalid-date', part: '1850-00-01', message: '1850-00-01 is not a real date.' },
	{ text: '0 March 1850', code: 'invalid-date', part: '0 March 1850', message: '0 March 1850 is not a real date.' },
	{ text: '4/31/1850', code: 'invalid-date', part: '4/31/1850', message: '4/31/1850 is not a real date.', options: { locale: 'en-US' } },
	{ text: '13/14/1850', code: 'invalid-date', part: '13/14/1850', message: '13/14/1850 is not a real date.' },
	// before 0000 or after 9999: outside the years EDTF holds here (no BCE years, no five-digit years)
	{ text: 'before 0000', code: 'invalid-date', part: 'before 0000', message: 'before 0000 is not a real date.' },
	{ text: 'Before 1 January 0000', code: 'invalid-date', part: 'Before 1 January 0000', message: 'Before 1 January 0000 is not a real date.' },
	{ text: 'before the 1st century', code: 'invalid-date', part: 'before the 1st century', message: 'before the 1st century is not a real date.' },
	{ text: 'after 9999', code: 'invalid-date', part: 'after 9999', message: 'after 9999 is not a real date.' },
	{ text: 'after winter 9999', code: 'invalid-date', part: 'after winter 9999', message: 'after winter 9999 is not a real date.' },
	{ text: 'after December 9999', code: 'invalid-date', part: 'after December 9999', message: 'after December 9999 is not a real date.' },
	{ text: 'after 31 December 9999', code: 'invalid-date', part: 'after 31 December 9999', message: 'after 31 December 9999 is not a real date.' },
	{ text: 'after the 9990s', code: 'invalid-date', part: 'after the 9990s', message: 'after the 9990s is not a real date.' },
	{ text: 'after the 9900s', code: 'invalid-date', part: 'after the 9900s', message: 'after the 9900s is not a real date.' },
	// numeric dates that could be read either way
	{ text: '1921-21', code: 'ambiguous', part: '1921-21', message: '1921-21 could be a season or a range of years: write the season as a word (winter 1921) or the years in full (1921 to 1924).' },
	{ text: '1921-24~', code: 'ambiguous', part: '1921-24~', message: '1921-24~ could be a season or a range of years: write the season as a word (winter 1921) or the years in full (1921 to 1924).' },
	{ text: '1930-24', code: 'ambiguous', part: '1930-24', message: '1930-24 could be a season or a range of years: write the season as a word (winter 1921) or the years in full (1921 to 1924).' },
	{ text: '1850-25', code: 'ambiguous', part: '1850-25', message: '1850-25 could be a season or a range of years: write the season as a word (winter 1921) or the years in full (1921 to 1924).' },
	{ text: '1850-41', code: 'ambiguous', part: '1850-41', message: '1850-41 could be a season or a range of years: write the season as a word (winter 1921) or the years in full (1921 to 1924).' },
	{ text: 'c. 1930-24', code: 'ambiguous', part: 'c. 1930-24', message: 'c. 1930-24 could be a season or a range of years: write the season as a word (winter 1921) or the years in full (1921 to 1924).' },
	{ text: '1950-21', code: 'ambiguous', part: '1950-21', message: '1950-21 could be a season or a range of years: write the season as a word (winter 1921) or the years in full (1921 to 1924).' },
	{ text: '1850-55~', code: 'invalid-date', part: '1850-55~', message: '1850-55~ is not a real date.' },
	// ranges that end before they start
	{ text: '1855/1850', code: 'reversed', part: '1855/1850', message: '1855/1850 ends before it starts.' },
	{ text: '1850 to 1845', code: 'reversed', part: '1850 to 1845', message: '1850 to 1845 ends before it starts.' },
	{ text: '1858–55', code: 'reversed', part: '1858–55', message: '1858–55 ends before it starts.' },
	{ text: '1858-55', code: 'invalid-date', part: '1858-55', message: '1858-55 is not a real date.' },
	{ text: '1855-1850', code: 'reversed', part: '1855-1850', message: '1855-1850 ends before it starts.' },
	{ text: 'c. 1858-55', code: 'invalid-date', part: 'c. 1858-55', message: 'c. 1858-55 is not a real date.' },
	{ text: 'Between 1855 and 1850', code: 'reversed', part: 'Between 1855 and 1850', message: 'Between 1855 and 1850 ends before it starts.' },
	// #418 minYear: a range that starts before the earliest year accepted (approximate dates by the year they name, not widened: review of #418)
	{ text: '0000', code: 'too-early', part: '0000', message: '0000 is too early: the earliest year accepted is 1.', options: { minYear: 1 } },
	{ text: '0000~', code: 'too-early', part: '0000~', message: '0000~ is too early: the earliest year accepted is 1.', options: { minYear: 1 } },
	{ text: '1st century', code: 'too-early', part: '1st century', message: '1st century is too early: the earliest year accepted is 1.', options: { minYear: 1 } },
	{ text: 'before 0001', code: 'too-early', part: 'before 0001', message: 'before 0001 is too early: the earliest year accepted is 1.', options: { minYear: 1 } },
	{ text: 'Circa 1849', code: 'too-early', part: 'Circa 1849', message: 'Circa 1849 is too early: the earliest year accepted is 1850.', options: { minYear: 1850 } },
	{ text: '1850 to 1950', code: 'too-early', part: '1850 to 1950', message: '1850 to 1950 is too early: the earliest year accepted is 1900.', options: { minYear: 1900 } },
	{ text: '1899-12-31', code: 'too-early', part: '1899-12-31', message: '1899-12-31 is too early: the earliest year accepted is 1900.', options: { minYear: 1900 } },
	// #423 clampMinYear: a value wholly before minYear is still refused
	{ text: '0000', code: 'too-early', part: '0000', message: '0000 is too early: the earliest year accepted is 1.', options: { minYear: 1, clampMinYear: true } },
	{ text: '0000~', code: 'too-early', part: '0000~', message: '0000~ is too early: the earliest year accepted is 1.', options: { minYear: 1, clampMinYear: true } },
	{ text: 'before 0001', code: 'too-early', part: 'before 0001', message: 'before 0001 is too early: the earliest year accepted is 1.', options: { minYear: 1, clampMinYear: true } },
	{ text: 'Circa 1849', code: 'too-early', part: 'Circa 1849', message: 'Circa 1849 is too early: the earliest year accepted is 1850.', options: { minYear: 1850, clampMinYear: true } },
	{ text: '1850 to 1899', code: 'too-early', part: '1850 to 1899', message: '1850 to 1899 is too early: the earliest year accepted is 1900.', options: { minYear: 1900, clampMinYear: true } },
	{ text: '1899-12-31', code: 'too-early', part: '1899-12-31', message: '1899-12-31 is too early: the earliest year accepted is 1900.', options: { minYear: 1900, clampMinYear: true } },
	{ text: '1st century', code: 'too-early', part: '1st century', message: '1st century is too early: the earliest year accepted is 100.', options: { minYear: 100, clampMinYear: true } },
	// other errors keep their code under minYear
	{ text: 'Foo', code: 'unrecognized', part: 'Foo', message: '"Foo" is not a date this field understands.', options: { minYear: 1 } },
	{ text: '30 February 1850', code: 'invalid-date', part: '30 February 1850', message: '30 February 1850 is not a real date.', options: { minYear: 1 } }
];

/** Strings `parseEDTF` rejects (and `isEDTF` says false to). */
export const EDTF_REJECTED: string[] = ['', '  ', 'abc', '1850-1855', '185', '18500', '-1850', 'Y170000002', '1850-03-12T10:00:00', '1850/1855/1860', '../..', '/', '../', '1855/1850', '1850-13', '1850-00', '1850-02-30', '1850-21-01', '1850-42', '1850-1X-32', '[1850,1851]', '1850~~'];

/** `edtfRange(edtf, approximate)`. */
export type RangeCase = { edtf: string; earliest: string | null; latest: string | null; approximate?: { years?: number; months?: number; days?: number } };

export const RANGES: RangeCase[] = [
	{ edtf: '1850', earliest: '1850-01-01', latest: '1850-12-31' },
	{ edtf: '1850~', earliest: '1840-01-01', latest: '1860-12-31', approximate: { years: 10 } },
	{ edtf: '1850-03~', earliest: '1849-12-01', latest: '1850-06-30', approximate: { months: 3 } },
	{ edtf: '1850-03-01~', earliest: '1850-02-28', latest: '1850-03-02', approximate: { days: 1 } },
	{ edtf: '1852-03-01~', earliest: '1852-02-29', latest: '1852-03-02', approximate: { days: 1 } },
	{ edtf: '1850-01~', earliest: '1849-12-01', latest: '1850-02-28' },
	{ edtf: '1850~', earliest: '1850-01-01', latest: '1850-12-31', approximate: { years: 0 } },
	{ edtf: '1850-03-12~', earliest: '1850-03-12', latest: '1850-03-12', approximate: { days: 0 } },
	{ edtf: '1850-03~', earliest: '1850-03-01', latest: '1850-03-31', approximate: { years: 1, months: 0, days: undefined } },
	// stored season codes are EDTF: never read as a range of years
	{ edtf: '1921-21', earliest: '1921-03-01', latest: '1921-05-31' },
	{ edtf: '1921-24', earliest: '1921-12-01', latest: '1922-02-28' },
	{ edtf: '1850-25', earliest: '1850-03-01', latest: '1850-05-31' },
	{ edtf: '1850-29', earliest: '1850-09-01', latest: '1850-11-30' },
	{ edtf: '1850-30', earliest: '1850-12-01', latest: '1851-02-28' },
	{ edtf: '1850-37', earliest: '1850-01-01', latest: '1850-04-30' },
	{ edtf: '1850-40', earliest: '1850-01-01', latest: '1850-06-30' },
	{ edtf: '1850-41', earliest: '1850-07-01', latest: '1850-12-31' },
	{ edtf: '1850-12~', earliest: '1850-11-01', latest: '1851-01-31' },
	{ edtf: '1850-01-03~', earliest: '1849-12-27', latest: '1850-01-10' },
	{ edtf: '0000-01-03~', earliest: '0000-01-01', latest: '0000-01-10' },
	{ edtf: '9999-12-30~', earliest: '9999-12-23', latest: '9999-12-31' },
	{ edtf: '1900-02-XX', earliest: '1900-02-01', latest: '1900-02-28' },
	{ edtf: '2000-02-XX', earliest: '2000-02-01', latest: '2000-02-29' },
	{ edtf: '1985-XX-3X', earliest: '1985-01-30', latest: '1985-12-31' },
	{ edtf: '18X0-02-29', earliest: '1820-02-29', latest: '1880-02-29' },
	{ edtf: '1850~/..', earliest: '1845-01-01', latest: null },
	{ edtf: '../1850~', earliest: null, latest: '1855-12-31' },
	{ edtf: '1850-03/1850-03', earliest: '1850-03-01', latest: '1850-03-31' },
	{ edtf: '1921-24/1922-21', earliest: '1921-12-01', latest: '1922-05-31' }
];

/**
 * #423: `edtfRange(edtf, { minYear, clampMinYear })` and `parseEDTF(edtf, { minYear, clampMinYear })` for stored values: the
 * range, or `too-early` when both refuse it (an EdtfError whose `code` is `too-early`).
 */
export const MIN_YEAR_RANGES: { edtf: string; minYear?: number; clampMinYear?: boolean; expect: { earliest: string | null; latest: string | null } | 'too-early' }[] = [
	{ edtf: '00XX', minYear: 1, expect: 'too-early' },
	{ edtf: '00XX', minYear: 1, clampMinYear: true, expect: { earliest: '0001-01-01', latest: '0099-12-31' } },
	{ edtf: '000X', minYear: 1, clampMinYear: true, expect: { earliest: '0001-01-01', latest: '0009-12-31' } },
	{ edtf: '0000', minYear: 1, clampMinYear: true, expect: 'too-early' },
	{ edtf: '0000', minYear: 1, expect: 'too-early' },
	{ edtf: '0001', minYear: 1, expect: { earliest: '0001-01-01', latest: '0001-12-31' } },
	{ edtf: '1852~', minYear: 1850, expect: { earliest: '1847-01-01', latest: '1857-12-31' } },
	{ edtf: '1852~', minYear: 1850, clampMinYear: true, expect: { earliest: '1850-01-01', latest: '1857-12-31' } },
	{ edtf: '1849~', minYear: 1850, clampMinYear: true, expect: 'too-early' },
	{ edtf: '1850/1950', minYear: 1900, expect: 'too-early' },
	{ edtf: '1850/1950', minYear: 1900, clampMinYear: true, expect: { earliest: '1900-01-01', latest: '1950-12-31' } },
	{ edtf: '1850/..', minYear: 1900, clampMinYear: true, expect: { earliest: '1900-01-01', latest: null } },
	{ edtf: '../1899', minYear: 1, expect: { earliest: null, latest: '1899-12-31' } },
	{ edtf: '../0000', minYear: 1, clampMinYear: true, expect: 'too-early' },
	// an open start has no earliest day to clamp: it stays null
	{ edtf: '../0150', minYear: 100, clampMinYear: true, expect: { earliest: null, latest: '0150-12-31' } },
	{ edtf: ' 1850 ', expect: { earliest: '1850-01-01', latest: '1850-12-31' } },
	{ edtf: '0000', clampMinYear: true, expect: { earliest: '0000-01-01', latest: '0000-12-31' } }
];

/** `formatEDTF(edtf, locale)`. */
export const FORMATS: { edtf: string; locale: string; expect: string }[] = [
	{ edtf: '1850-03-12', locale: 'en-GB', expect: '12 March 1850' },
	{ edtf: '1850-03-12', locale: 'en-US', expect: 'March 12, 1850' },
	{ edtf: '1850-03', locale: 'de-DE', expect: 'März 1850' },
	{ edtf: '0050-06-15', locale: 'en-US', expect: 'June 15, 50' },
	{ edtf: '185X/1872', locale: 'en-US', expect: '1850s to 1872' },
	{ edtf: '1850~', locale: 'en-US', expect: 'about 1850' },
	{ edtf: '1921-21', locale: 'en-US', expect: 'spring 1921' },
	{ edtf: '1921-24', locale: 'en-US', expect: 'winter 1921' },
	{ edtf: '1850-25', locale: 'en-US', expect: 'spring 1850 (Northern Hemisphere)' },
	{ edtf: '1850-29', locale: 'en-US', expect: 'spring 1850 (Southern Hemisphere)' },
	{ edtf: '1850-30', locale: 'en-US', expect: 'summer 1850 (Southern Hemisphere)' },
	{ edtf: '1850-37', locale: 'en-US', expect: 'first four months of 1850' },
	{ edtf: '1850-40', locale: 'en-US', expect: 'first half of 1850' },
	{ edtf: '1850-41', locale: 'en-US', expect: 'second half of 1850' },
	// open ends on a whole year read by the rounder year beside them ("before 1900" for ../1899, "after 1905" for 1906/..), else
	// inclusive words; ../1899 and ../1900 read differently. Typed text keeps its own words (PARSED above).
	{ edtf: '../1899', locale: 'en-US', expect: 'before 1900' },
	{ edtf: '../1900', locale: 'en-US', expect: 'until 1900' },
	{ edtf: '../1899~', locale: 'en-US', expect: 'before about 1900' },
	{ edtf: '../1899?', locale: 'en-US', expect: 'before 1900?' },
	{ edtf: '../1856', locale: 'en-US', expect: 'until 1856' },
	{ edtf: '../1854', locale: 'en-US', expect: 'before 1855' },
	{ edtf: '../1909', locale: 'en-US', expect: 'before 1910' },
	{ edtf: '../9999', locale: 'en-US', expect: 'until 9999' },
	{ edtf: '../1899-12', locale: 'en-US', expect: 'until December 1899' },
	{ edtf: '1901/..', locale: 'en-US', expect: 'after 1900' },
	{ edtf: '1900/..', locale: 'en-US', expect: 'from 1900' },
	{ edtf: '1901?/..', locale: 'en-US', expect: 'after 1900?' },
	{ edtf: '1906/..', locale: 'en-US', expect: 'after 1905' },
	{ edtf: '1911/..', locale: 'en-US', expect: 'after 1910' },
	{ edtf: '1907/..', locale: 'en-US', expect: 'from 1907' },
	{ edtf: '0001/..', locale: 'en-US', expect: 'from 1' },
	{ edtf: '1901-03/..', locale: 'en-US', expect: 'from March 1901' },
	{ edtf: 'not edtf', locale: 'en-US', expect: 'not edtf' },
	{ edtf: '', locale: 'en-US', expect: '' }
];

/** `formatHistoricalRange(start, end, 'en-US')`. */
export const HISTORICAL_RANGES: { start: string | null; end: string | null; expect: string }[] = [
	{ start: '1850', end: '1855', expect: '1850–1855' },
	{ start: '1850~', end: '1921-21', expect: 'about 1850 – spring 1921' },
	{ start: '1850', end: null, expect: 'from 1850' },
	{ start: null, end: '1900', expect: 'until 1900' },
	{ start: '  ', end: '', expect: '' },
	{ start: null, end: null, expect: '' },
	{ start: '1850~', end: ' 1850~ ', expect: 'about 1850' }
];

/** `formatDateRange(earliest, latest, 'en-US')`. */
export const DATE_RANGES: { earliest: string | null; latest: string | null; expect: string }[] = [
	{ earliest: '1845-01-01', latest: '1855-12-31', expect: '1845–1855' },
	{ earliest: '1850-01-01', latest: '1850-12-31', expect: '1850' },
	{ earliest: '1921-03-01', latest: '1921-05-31', expect: 'March – May 1921' },
	{ earliest: '1921-03-01', latest: '1921-03-31', expect: 'March 1921' },
	{ earliest: '1850-03-12', latest: '1850-03-12', expect: 'Mar 12, 1850' },
	{ earliest: '1850-03-12', latest: '1850-03-19', expect: 'Mar 12 – 19, 1850' },
	{ earliest: null, latest: '1900-12-31', expect: '… – Dec 31, 1900' },
	{ earliest: '1900-01-01', latest: null, expect: 'Jan 1, 1900 – …' },
	{ earliest: null, latest: null, expect: '' }
];

/** `historicalRangeLabel(start, end, { context, spaced, locale: 'en-US' })`. */
export const RANGE_LABELS: { start: string | null; end: string | null; context?: 'span' | 'lifespan' | 'point'; spaced?: boolean; expect: string }[] = [
	{ start: '1850', end: '1857', context: 'lifespan', expect: '1850–1857' },
	{ start: '1850', end: null, context: 'lifespan', expect: 'born 1850' },
	{ start: null, end: '1857', context: 'lifespan', expect: 'died 1857' },
	{ start: '1850~', end: '1857-21', context: 'lifespan', expect: 'about 1850 – spring 1857' },
	{ start: '', end: ' ', context: 'lifespan', expect: '' },
	{ start: '1768', end: '1790', context: 'span', expect: '1768–1790' },
	{ start: '1768', end: null, context: 'span', expect: 'from 1768' },
	{ start: null, end: '1790', context: 'span', expect: 'until 1790' },
	{ start: '1768', end: null, expect: 'from 1768' },
	{ start: null, end: null, context: 'span', expect: '' },
	// #418: a point is one date, written bare whichever value holds it
	{ start: '1850', end: null, context: 'point', expect: '1850' },
	{ start: null, end: '1850~', context: 'point', expect: 'about 1850' },
	{ start: '1850-03-12', end: '', context: 'point', expect: 'March 12, 1850' },
	{ start: '1850', end: '1850', context: 'point', expect: '1850' },
	{ start: '1850', end: '1852', context: 'point', expect: '1850–1852' },
	{ start: null, end: null, context: 'point', expect: '' },
	// #418: spaced puts spaces around the dash every time
	{ start: '1850', end: '1857', spaced: true, expect: '1850 – 1857' },
	{ start: '1850', end: '1857', context: 'lifespan', spaced: true, expect: '1850 – 1857' },
	{ start: '1850~', end: '1857-21', spaced: true, expect: 'about 1850 – spring 1857' },
	{ start: '1850', end: '1857', spaced: false, expect: '1850–1857' },
	{ start: '1850', end: null, spaced: true, expect: 'from 1850' },
	// #418: a lone open range already says "from" / "until" (not "from from 1850")
	{ start: '1850/..', end: null, context: 'span', expect: 'from 1850' },
	{ start: '1901/..', end: null, expect: 'after 1900' },
	{ start: null, end: '../1900', context: 'span', expect: 'until 1900' },
	{ start: null, end: '../1899', expect: 'before 1900' },
	{ start: '../1900', end: null, expect: 'until 1900' },
	{ start: '1850/1855', end: null, expect: 'from 1850 to 1855' },
	{ start: '1850/..', end: null, context: 'point', expect: 'from 1850' },
	{ start: '1901/..', end: null, context: 'lifespan', expect: 'born after 1900' },
	// review of #418: a lone open range in a lifespan keeps "born" / "died" only before "before" and "after"; "from" / "until" are written bare
	{ start: '1850/..', end: null, context: 'lifespan', expect: 'from 1850' },
	{ start: '../1900', end: null, context: 'lifespan', expect: 'until 1900' },
	{ start: '../1899', end: null, context: 'lifespan', expect: 'born before 1900' },
	{ start: null, end: '../1900', context: 'lifespan', expect: 'until 1900' },
	{ start: null, end: '1900/..', context: 'lifespan', expect: 'from 1900' },
	{ start: null, end: '../1899', context: 'lifespan', expect: 'died before 1900' },
	{ start: null, end: '1906/..', context: 'lifespan', expect: 'died after 1905' },
	{ start: null, end: '1906/..', context: 'point', expect: 'after 1905' },
	{ start: null, end: '1906/..', context: 'span', expect: 'after 1905' },
	// with both values an open range gives its closed end: not "from 1850 – 1860"
	{ start: '1850/..', end: '1860', expect: '1850–1860' },
	{ start: '1850/..', end: '1860', context: 'lifespan', expect: '1850–1860' },
	{ start: '1850~', end: '../1860', spaced: true, expect: 'about 1850 – 1860' },
	{ start: '1850/..', end: '../1900', expect: '1850–1900' },
	{ start: '1850/..', end: '1850', expect: '1850' },
	{ start: '1850-03/..', end: '1851', context: 'point', expect: 'March 1850 – 1851' }
];

/**
 * #423: wording of an app's own for `historicalRangeLabel`, through the optional keys of `EdtfText`: it reproduces each label of the
 * issue (see CUSTOM_RANGE_LABELS). Functions, so the browser run reads it from the harness page (`__h.lib.edtfCases`).
 */
export const CUSTOM_RANGE_TEXT = {
	range: (a: string, b: string) => `${a} – ${b}`,
	interval: (a: string, b: string) => `${a} – ${b}`,
	// a stored open end reads "1850 or later"...
	from: (d: string) => `${d} or later`,
	same: (d: string) => `${d} – ${d}`,
	// ...and stays so in a pair
	pairOpen: (reading: string) => reading,
	// ...but a start alone in a span is "from 1850"
	spanStart: (d: string, v: { open?: string }) => (v.open ? d : `from ${d}`),
	lifespanStart: (d: string, v: { open?: string }) => (v.open ? d : `born ${d}`),
	lifespanEnd: (d: string, v: { interval: boolean }) => (v.interval ? d : `died ${d}`),
	pointEnd: (d: string) => `until ${d}`
};

/** #423: `historicalRangeLabel(start, end, { context, locale: 'en-US', text: CUSTOM_RANGE_TEXT })`: the six labels of the issue, then the rest of the keys. */
export const CUSTOM_RANGE_LABELS: { start: string | null; end: string | null; context?: 'span' | 'lifespan' | 'point'; expect: string }[] = [
	{ start: '1850', end: null, context: 'span', expect: 'from 1850' },
	{ start: '1850', end: '1850', expect: '1850 – 1850' },
	{ start: '1850/..', end: '1860', expect: '1850 or later – 1860' },
	{ start: '../1899', end: null, context: 'lifespan', expect: 'before 1900' },
	{ start: null, end: '1850/1855', context: 'lifespan', expect: '1850 – 1855' },
	{ start: null, end: '1857', context: 'point', expect: 'until 1857' },
	// the same keys elsewhere
	{ start: '1850/..', end: null, context: 'span', expect: '1850 or later' },
	{ start: '1850', end: null, context: 'lifespan', expect: 'born 1850' },
	{ start: null, end: '1857', context: 'lifespan', expect: 'died 1857' },
	{ start: '1850', end: null, context: 'point', expect: '1850' },
	{ start: null, end: '1790', context: 'span', expect: 'until 1790' },
	{ start: '1850/..', end: '1850', expect: '1850 or later – 1850' },
	{ start: '1850', end: '../1860', expect: '1850 – until 1860' },
	{ start: '1850', end: '1855', expect: '1850 – 1855' }
];
