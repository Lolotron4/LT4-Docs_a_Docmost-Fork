import { isOfficeConvertible, officeServiceUrl, pdfFileName } from './office-convert.util';

describe('office-convert util', () => {
  const old = process.env.LT4_OFFICE_URL;
  afterEach(() => {
    process.env.LT4_OFFICE_URL = old;
  });

  it('erkennt umwandelbare Office-Dateien', () => {
    expect(isOfficeConvertible('Brief.DOCX')).toBe(true);
    expect(isOfficeConvertible('folien.pptx')).toBe(true);
    expect(isOfficeConvertible('bild.jpg')).toBe(false);
    expect(isOfficeConvertible('docx')).toBe(false);
  });

  it('baut einen sauberen PDF-Namen', () => {
    expect(pdfFileName('../x/Elternbrief.docx')).toBe('Elternbrief.pdf');
    expect(pdfFileName('a"b\r\n.odt')).toBe('ab.pdf');
  });

  it('nimmt nur http(s)-Adressen als Office-Dienst', () => {
    process.env.LT4_OFFICE_URL = 'http://office:3000/';
    expect(officeServiceUrl()).toBe('http://office:3000');
    process.env.LT4_OFFICE_URL = 'file:///etc';
    expect(officeServiceUrl()).toBeNull();
    process.env.LT4_OFFICE_URL = '';
    expect(officeServiceUrl()).toBeNull();
  });
});
