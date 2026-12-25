// Expected behaviour of src/lib/edtf.ts (#408), as data: tests-ssr/edtf.test.mjs runs it in Node and tests/historical-date-input-408.spec.ts
// runs it again in the browser (the browser run is what the per-file coverage floor counts). Descriptions are in en-US unless a case says.

/** `parseHistoricalDate(text, { locale: 'en-US', ...options })` succeeds with this EDTF, range and description. */
export type ParseCase = { text: string; edtf: string; earliest: string | null; latest: string | null; description: string; options?: { numericOrder?: 'dmy' | 'mdy'; locale?: string; approximate?: { years?: number; months?: number; days?: number } } };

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
	{ text: '~1850', edtf: '1850~', earliest: '1845-01-01', latest: '1855-12-31', description: 'about 1850' },
	{ text: '1850 ~', edtf: '1850~', earliest: '1845-01-01', latest: '1855-12-31', description: 'about 1850' },
	{ text: 'c. 1850', edtf: '1850~', earliest: '1848-01-01', latest: '1852-12-31', description: 'about 1850', options: { approximate: { years: 2 } } },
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
	{ text: '1921—24', edtf: '1921/1924', earliest: '1921-01-01', latest: '1924-12-31', description: '1921 to 1924' },
	{ text: '1850 to 1855', edtf: '1850/1855', earliest: '1850-01-01', latest: '1855-12-31', description: '1850 to 1855' },
	{ text: '1850 until 1855', edtf: '1850/1855', earliest: '1850-01-01', latest: '1855-12-31', description: '1850 to 1855' },
	{ text: 'from 1850 to 1855', edtf: '1850/1855', earliest: '1850-01-01', latest: '1855-12-31', description: '1850 to 1855' },
	{ text: 'between 1850 and 1855', edtf: '1850/1855', earliest: '1850-01-01', latest: '1855-12-31', description: '1850 to 1855' },
	{ text: 'between March 1850 and 4 May 1851', edtf: '1850-03/1851-05-04', earliest: '1850-03-01', latest: '1851-05-04', description: 'March 1850 to May 4, 1851' },
	{ text: 'c. 1850 to spring 1855', edtf: '1850~/1855-21', earliest: '1845-01-01', latest: '1855-05-31', description: 'about 1850 to spring 1855' },
	{ text: '1850s to 1870s', edtf: '185X/187X', earliest: '1850-01-01', latest: '1879-12-31', description: '1850s to 1870s' },
	{ text: '1850 to 1850', edtf: '1850/1850', earliest: '1850-01-01', latest: '1850-12-31', description: '1850 to 1850' },
	// open ranges
	{ text: 'before 1900', edtf: '../1900', earliest: null, latest: '1900-12-31', description: 'before 1900' },
	{ text: 'by March 1900', edtf: '../1900-03', earliest: null, latest: '1900-03-31', description: 'before March 1900' },
	{ text: '1900 or earlier', edtf: '../1900', earliest: null, latest: '1900-12-31', description: 'before 1900' },
	{ text: 'after 1900', edtf: '1900/..', earliest: '1900-01-01', latest: null, description: 'after 1900' },
	{ text: 'since 1900', edtf: '1900/..', earliest: '1900-01-01', latest: null, description: 'after 1900' },
	{ text: 'from 1900', edtf: '1900/..', earliest: '1900-01-01', latest: null, description: 'after 1900' },
	{ text: '1900 or later', edtf: '1900/..', earliest: '1900-01-01', latest: null, description: 'after 1900' },
	// ───── EDTF as is
	{ text: '1850~', edtf: '1850~', earliest: '1845-01-01', latest: '1855-12-31', description: 'about 1850' },
	{ text: '1921-21', edtf: '1921-21', earliest: '1921-03-01', latest: '1921-05-31', description: 'spring 1921' },
	{ text: '1921-24', edtf: '1921-24', earliest: '1921-12-01', latest: '1922-02-28', description: 'winter 1921' },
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
	{ text: '../1900', edtf: '../1900', earliest: null, latest: '1900-12-31', description: 'before 1900' },
	{ text: '1900/..', edtf: '1900/..', earliest: '1900-01-01', latest: null, description: 'after 1900' },
	{ text: '/1900', edtf: '/1900', earliest: null, latest: '1900-12-31', description: 'unknown to 1900' },
	{ text: '1900/', edtf: '1900/', earliest: '1900-01-01', latest: null, description: '1900 to unknown' },
	{ text: '1850-25', edtf: '1850-25', earliest: '1850-03-01', latest: '1850-05-31', description: 'spring 1850 (Northern Hemisphere)' },
	{ text: '1850-29', edtf: '1850-29', earliest: '1850-09-01', latest: '1850-11-30', description: 'spring 1850 (Southern Hemisphere)' },
	{ text: '1850-30', edtf: '1850-30', earliest: '1850-12-01', latest: '1851-02-28', description: 'summer 1850 (Southern Hemisphere)' },
	{ text: '1850-37', edtf: '1850-37', earliest: '1850-01-01', latest: '1850-04-30', description: 'first four months of 1850' },
	{ text: '1850-40', edtf: '1850-40', earliest: '1850-01-01', latest: '1850-06-30', description: 'first half of 1850' },
	{ text: '1850-41', edtf: '1850-41', earliest: '1850-07-01', latest: '1850-12-31', description: 'second half of 1850' },
	{ text: '0000', edtf: '0000', earliest: '0000-01-01', latest: '0000-12-31', description: '0' },
	{ text: '0001~', edtf: '0001~', earliest: '0000-01-01', latest: '0006-12-31', description: 'about 1' },
	{ text: '9999~', edtf: '9999~', earliest: '9994-01-01', latest: '9999-12-31', description: 'about 9999' },
	// ───── month names of the locale, besides English
	{ text: '12 mars 1850', edtf: '1850-03-12', earliest: '1850-03-12', latest: '1850-03-12', description: '12 mars 1850', options: { locale: 'fr-FR' } },
	{ text: 'févr. 1850', edtf: '1850-02', earliest: '1850-02-01', latest: '1850-02-28', description: 'février 1850', options: { locale: 'fr-FR' } }
];

/** `parseHistoricalDate(text, options)` fails with this code, naming this part (as written). */
export type ParseErrorCase = { text: string; code: 'empty' | 'unrecognized' | 'invalid-date' | 'ambiguous' | 'reversed'; part: string; message: string; options?: { numericOrder?: 'dmy' | 'mdy'; locale?: string } };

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
	{ text: '13/14/1850', code: 'invalid-date', part: '13/14/1850', message: '13/14/1850 is not a real date.' },
	{ text: '4/31/1850', code: 'invalid-date', part: '4/31/1850', message: '4/31/1850 is not a real date.' },
	// numeric dates that could be read either way
	{ text: '3/4/1850', code: 'ambiguous', part: '3/4/1850', message: '3/4/1850 could be day/month or month/day: write the month as a word.' },
	// ranges that end before they start
	{ text: '1855/1850', code: 'reversed', part: '1855/1850', message: '1855/1850 ends before it starts.' },
	{ text: '1850 to 1845', code: 'reversed', part: '1850 to 1845', message: '1850 to 1845 ends before it starts.' },
	{ text: '1858–55', code: 'reversed', part: '1858–55', message: '1858–55 ends before it starts.' },
	{ text: '1858-55', code: 'invalid-date', part: '1858-55', message: '1858-55 is not a real date.' },
	{ text: 'Between 1855 and 1850', code: 'reversed', part: 'Between 1855 and 1850', message: 'Between 1855 and 1850 ends before it starts.' }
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

/** `formatEDTF(edtf, locale)`. */
export const FORMATS: { edtf: string; locale: string; expect: string }[] = [
	{ edtf: '1850-03-12', locale: 'en-GB', expect: '12 March 1850' },
	{ edtf: '1850-03-12', locale: 'en-US', expect: 'March 12, 1850' },
	{ edtf: '1850-03', locale: 'de-DE', expect: 'März 1850' },
	{ edtf: '0050-06-15', locale: 'en-US', expect: 'June 15, 50' },
	{ edtf: '185X/1872', locale: 'en-US', expect: '1850s to 1872' },
	{ edtf: '1850~', locale: 'en-US', expect: 'about 1850' },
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
